'use client';
import { useEffect, useMemo } from 'react';
import { Color } from 'three';
import type { ItemLive, WashLive } from '@/features/devices/domain/item-live.model';
import { create } from 'zustand';
import { onHomeChange } from '@/core/services/home-assistant/ha-home.utils';
import { createRetainer } from '@/core/utils/retainer.utils';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import {
  runStatus,
  thresholdsFor,
  toWatts,
  familyOf,
  pushWatts,
  type Family,
  type Sample,
} from '@/features/devices/domain/running.utils';
import { classifySensor } from '@/features/devices/domain/sensors.utils';
import { useStore, usePoll } from '@/features/plans/application/plans.store';
import { getInjection } from '@/core/di/container';
import '@/features/live/domain/live.module';
import type { IHistoryRepository } from '@/features/live/domain/history.repository.interface';
import { LIVE_TYPES } from '@/features/live/domain/live.types';
import type { Item } from '@/features/plans/domain/plan.model';
import { badgeOf, washColor } from '@/features/appliances/domain/wash-words.utils';
import { isWashLike, washdataOf } from '@/features/appliances/domain/washdata.utils';
import { washView } from '@/features/appliances/domain/wash-view.utils';

const KEEP_MS = 3 * 3_600_000; // how much power history the run detector keeps and fetches
const HISTORY_POINTS = 400;

/** Recent watts of every plug power sensor in use: live readings pushed at each poll, earlier ones from /api/ha/history. */
export const useWatts = create<{ buf: Record<string, Sample[]> }>(() => ({ buf: {} }));
const tracked = new Set<string>();
let epoch = 0; // counts the homes shown so far: history that arrives from an older one is dropped
let unsubscribe: (() => void) | undefined;

function wire() {
  unsubscribe = usePoll.subscribe(() => {
    // every poll, even an unchanged one: a steady reading still has to build up a run
    const { states } = useStore.getState();
    const now = Date.now();
    useWatts.setState(({ buf }) => {
      const next = { ...buf };
      for (const id of tracked) {
        const st = states[id];
        const w = st && toWatts(st.state, st.attributes.unit_of_measurement);
        if (w != null) next[id] = pushWatts(next[id] ?? [], now, w, KEEP_MS);
      }
      return { buf: next };
    });
  });
}

function unwire() {
  unsubscribe?.();
  unsubscribe = undefined;
  epoch++; // a history still on its way is dropped
  tracked.clear();
  useWatts.setState({ buf: {} });
}

/** The poll subscription and the buffers live while an item that reads a plug's power is mounted. */
export const retainWatts = createRetainer(wire, unwire);

export function trackPlug(entity: string) {
  if (tracked.has(entity)) return;
  tracked.add(entity);
  const mine = epoch;
  const unit = useStore.getState().states[entity]?.attributes.unit_of_measurement;
  // History is an extra: without it (no recorder, request failed) the live buffer alone still detects a run, just from "now" on.
  getInjection<IHistoryRepository>(LIVE_TYPES.HistoryRepository)
    .fetchHistory([entity], KEEP_MS / 3_600_000, { points: HISTORY_POINTS })
    .then((r) => {
      const s = r.series[entity];
      if (s?.kind !== 'num' || mine !== epoch) return;
      const old = s.t.map((t, i) => ({ t, w: toWatts(String(s.v[i]), unit) ?? 0 }));
      useWatts.setState(({ buf }) => {
        const live = buf[entity] ?? [];
        const first = live[0]?.t ?? Infinity;
        return { buf: { ...buf, [entity]: [...old.filter((p) => p.t < first), ...live] } };
      });
    })
    // retried the next time an item with this plug mounts; a failure of an older owner must not untrack the new one
    .catch(() => mine === epoch && tracked.delete(entity));
}

// Another home on screen: the watts of its plugs are not this home's. Items mount again with the new plan and fetch their own history.
onHomeChange(() => {
  epoch++;
  tracked.clear();
  useWatts.setState({ buf: {} });
});

const FLAVOUR: Partial<
  Record<Family, { tint: string; steam?: boolean; flicker?: boolean; pulse?: boolean }>
> = {
  dryer: { tint: '#ffb066' },
  dishwasher: { tint: '#4aa3ff', pulse: true },
  kettle: { tint: '#ffc27a', steam: true },
  coffee: { tint: '#ffb868', steam: true },
  tv: { tint: '#8fbaff', flicker: true },
  printer: { tint: '#5ad7ff' },
  dehumidifier: { tint: '#8fd3ff' },
};

const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

/** The recent watts of a power sensor (live readings plus fetched history), starting to collect them on first use. */
export function useRecentWatts(entity?: string): Sample[] | undefined {
  const buf = useWatts((s) => (entity ? s.buf[entity] : undefined));
  useEffect(() => {
    if (!entity) return;
    const release = retainWatts();
    trackPlug(entity);
    return release; // the last reader to go stops the poll subscription and drops the buffers
  }, [entity]);
  return buf;
}

/**
 * What an item's Home Assistant link means beyond on / off: a sensor reading (item.entity is a sensor), or "is it running"
 * for an appliance on a smart plug (item.params.powerEntity, plus plugEntity and runAbove), worked out from the power draw. An item linked to any entity of a
 * WashData device (src/features/appliances/domain/washdata.utils.ts) gets that device's own view instead, which wins over a plug.
 */
export function useItemLive(item: Item): ItemLive {
  const powerId = text(item.params?.powerEntity);
  const plugId = text(item.params?.plugEntity);
  const runAbove = typeof item.params?.runAbove === 'number' ? item.params.runAbove : undefined;
  const st = useStore((s) => (item.entity ? s.states[item.entity] : undefined));
  const power = useStore((s) => (powerId ? s.states[powerId] : undefined));
  const plug = useStore((s) => (plugId ? s.states[plugId] : undefined));
  const buf = useRecentWatts(powerId);
  // only an entity that looks like a WashData one watches every state; any other item keeps its cheap, per-entity subscription
  const washStates = useStore((s) => (isWashLike(item.entity) ? s.states : undefined));
  const wash = useMemo<WashLive | undefined>(() => {
    const dev = washStates && washdataOf(washStates, item.entity);
    if (!dev) return undefined;
    const view = washView(washStates, dev.base);
    return { view, badge: badgeOf(view), tint: new Color(washColor(view)) };
  }, [washStates, item.entity]);

  const kind = item.kind;
  const family = useMemo(() => familyOf(`${kind} ${CATALOG[kind]?.label ?? ''}`), [kind]);
  return useMemo(() => {
    if (wash) return { wash };
    const sensor = classifySensor(st) ?? undefined;
    if (!powerId) return { sensor };
    const watts = power ? toWatts(power.state, power.attributes.unit_of_measurement) : null;
    const switchOn =
      plug && plug.state !== 'unavailable' && plug.state !== 'unknown'
        ? plug.state === 'on'
        : undefined;
    const status = runStatus({
      powerW: watts,
      switchOn,
      thresholds: thresholdsFor(family, runAbove),
      history: buf,
    });
    const f = FLAVOUR[family];
    return {
      sensor,
      run: {
        family,
        status,
        watts,
        running: status.state === 'running',
        tint: f && new Color(f.tint),
        steam: !!f?.steam,
        flicker: !!f?.flicker,
        pulse: !!f?.pulse,
      },
    };
  }, [wash, st, power, plug, buf, powerId, family, runAbove]);
}
