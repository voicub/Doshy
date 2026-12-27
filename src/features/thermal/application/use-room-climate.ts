'use client';
// The numbers behind the Rooms layer: the sensors of every room (found once per plan and area list), and one value per room for the chosen metric, either from the live states
// (which the history replay swaps for the past) or aggregated over 24 hours, 7 days or 30 days from the history layer. One request for all the sensors of the metric.
import { startPolling } from '@/core/utils/poll.utils';
import { useEffect, useMemo, useState } from 'react';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import { useHistorySeries } from '@/features/time-machine/application/history-series.service';
import { useTimeCursor } from '@/features/time-machine/application/time-cursor.store';
import { resolutionLabel } from '@/features/time-machine/domain/series.utils';
import { toStepSeriesMap, type Pick } from '@/features/thermal/domain/series-adapter.utils';
import {
  entitiesOfMetric,
  roomPicks,
  type AreaCtx,
  type RoomPicks,
} from '@/features/thermal/domain/room-sensors.utils';
import { roomValues, type RoomValue } from '@/features/thermal/domain/room-metric.utils';
import { RANGE_HOURS } from '@/features/thermal/domain/thermal-metrics.utils';
import { resolveThermal, type ThermalMetric } from '@/features/thermal/domain/thermal.model';
import { useThermalUi } from './thermal-ui.store';
import type { Aggregate, RangeKey } from '@/features/thermal/domain/thermal-metrics.utils';

const MINUTE = 60_000;
/** A live window is refreshed this often (one request, cached): the numbers of "7 days" are never older than this. */
const REFRESH_MS = 5 * MINUTE;

// Every copy of the layer (one per level), the legend and the controls ask for the same picks: a one-slot memo keeps them to one scan per plan.
let lastPicks: { plan: Plan; ctx: AreaCtx; size: number; value: Record<string, RoomPicks> } | null =
  null;
function picksFor(
  plan: Plan,
  states: Record<string, HAState>,
  ctx: AreaCtx,
): Record<string, RoomPicks> {
  const size = Object.keys(states).length;
  if (
    lastPicks &&
    lastPicks.plan === plan &&
    lastPicks.ctx.entityArea === ctx.entityArea &&
    lastPicks.ctx.areas === ctx.areas &&
    lastPicks.size === size
  )
    return lastPicks.value;
  const value = roomPicks(plan, states, ctx);
  lastPicks = { plan, ctx, size, value };
  return value;
}

export type RoomClimate = {
  metric: ThermalMetric;
  range: RangeKey;
  agg: Aggregate;
  picks: Record<string, RoomPicks>;
  values: Record<string, RoomValue>;
  loading: boolean;
  error: string | null;
  /** Asks the history again after a failure. */
  retry: () => void;
  /** The window the numbers cover (null for Now). */
  window: { from: number; to: number } | null;
  /** "6 minute averages" and similar, from the history layer; '' for Now. */
  resolution: string;
};

/** What a range needs from the history layer: buckets of about this many per window. */
const POINTS: Record<Exclude<RangeKey, 'now'>, number> = { '24h': 240, '7d': 168, '30d': 240 };
const pickFor = (agg: Aggregate): Pick => (agg === 'min' ? 'lo' : agg === 'max' ? 'hi' : 'v');

/** The sensors of every room, without asking the history for anything. */
export function useRoomPicks(): Record<string, RoomPicks> {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const entityArea = useAreas((s) => s.entityArea);
  const areas = useAreas((s) => s.areas);
  return picksFor(plan, states, { entityArea, areas });
}

export function useRoomClimate(): RoomClimate {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const picks = useRoomPicks();
  const { metric, range, agg } = useThermalUi();
  const at = useTimeCursor((s) => s.at);
  const [slot, setSlot] = useState(() => Math.floor(Date.now() / REFRESH_MS));
  useEffect(() => {
    if (range === 'now' || at !== null) return;
    return startPolling(() => setSlot(Math.floor(Date.now() / REFRESH_MS)), REFRESH_MS, {
      immediate: false,
      jitter: 0, // the slot is a wall-clock bucket
    });
  }, [range, at]);
  const entities = useMemo(() => entitiesOfMetric(picks, metric), [picks, metric]);
  const window = useMemo(() => {
    if (range === 'now') return null;
    const to = at !== null ? Math.floor(at / MINUTE) * MINUTE : slot * REFRESH_MS;
    return { from: to - RANGE_HOURS[range] * 3_600_000, to };
  }, [range, at, slot]);
  const load = useHistorySeries(entities, window?.from ?? 0, window?.to ?? 0, {
    points: range === 'now' ? undefined : POINTS[range],
    enabled: !!window,
  });
  const comfort = useMemo(() => resolveThermal(plan).comfort, [plan]);
  const bundle = load.bundle;
  const values = useMemo(() => {
    const series = bundle ? toStepSeriesMap(bundle.series, pickFor(agg)) : {};
    return roomValues(picks, { metric, agg, range: window ?? undefined, comfort }, series, states);
  }, [picks, metric, agg, window, comfort, bundle, states]);
  const first = bundle ? Object.values(bundle.series)[0] : undefined;
  return {
    metric,
    range,
    agg,
    picks,
    values,
    loading: load.status === 'loading',
    error: load.error,
    retry: load.retry,
    window,
    resolution: first ? resolutionLabel(first) : '',
  };
}
