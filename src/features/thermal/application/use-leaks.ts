'use client';
// The heat leaks of the house: right now (open windows and doors, each room's temperature, the outdoor temperature, the thermostat) and over the last day or week from the
// history layer. The physics is pure: src/features/thermal/domain/leak.utils.ts.
import { useMemo } from 'react';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import { useStore } from '@/features/plans/application/plans.store';
import { useHistorySeries } from '@/features/time-machine/application/history-series.service';
import { useTimeCursor } from '@/features/time-machine/application/time-cursor.store';
import {
  draftArrows,
  leakNow,
  leakOpenings,
  leakOverRange,
  type DraftArrow,
  type LeakHistory,
  type LeakRoom,
} from '@/features/thermal/domain/leak.utils';
import {
  climateOf,
  outdoorNow,
  outdoorTempEntity,
} from '@/features/thermal/domain/room-links.utils';
import { roomValues } from '@/features/thermal/domain/room-metric.utils';
import { toStepSeriesMap } from '@/features/thermal/domain/series-adapter.utils';
import { resolveThermal } from '@/features/thermal/domain/thermal.model';
import { useRoomPicks } from './use-room-climate';

export type Leaks = { leaks: LeakRoom[]; arrows: DraftArrow[]; tOut: number | undefined };
const NONE: Leaks = { leaks: [], arrows: [], tOut: undefined };

/** Which rooms are losing heat through an open window or door right now (follows the replay: the states are the past while it runs). */
export function useLeaks(): Leaks {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const entityArea = useAreas((s) => s.entityArea);
  const areas = useAreas((s) => s.areas);
  const picks = useRoomPicks();
  return useMemo(() => {
    if (!leakOpenings(plan).length) return NONE;
    const settings = resolveThermal(plan);
    const tIn = roomValues(
      picks,
      { metric: 'temperature', agg: 'mean', comfort: settings.comfort },
      {},
      states,
    );
    const tOut = outdoorNow(states);
    const leaks = leakNow(plan, states, {
      tOutOf: () => tOut,
      tInOf: (id) => tIn[id]?.value ?? undefined,
      roomHeating: (id) => {
        const room = plan.rooms.find((r) => r.id === id);
        return (
          !!room &&
          climateOf(plan, states, room, { entityArea, areas }).some(
            (c) => states[c]?.attributes.hvac_action === 'heating',
          )
        );
      },
      settings,
    });
    return { leaks, arrows: draftArrows(plan, leaks), tOut };
  }, [plan, states, picks, entityArea, areas]);
}

const MINUTE = 60_000;

/** The energy the open windows and doors let out over the last `hours` (null: not asked). One history request. */
export function useLeakHistory(hours: number | null): {
  history: LeakHistory | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
} {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const picks = useRoomPicks();
  const at = useTimeCursor((s) => s.at);
  const to = Math.floor((at ?? Date.now()) / MINUTE) * MINUTE;
  const from = to - (hours ?? 0) * 3_600_000;
  const outEntity = outdoorTempEntity(states);
  const entities = useMemo(() => {
    const rooms = new Set(leakOpenings(plan).map((o) => o.roomId));
    return [
      ...new Set([
        ...leakOpenings(plan).map((o) => o.entity),
        ...[...rooms].flatMap((r) => picks[r]?.temperature?.ids ?? []),
        ...(outEntity ? [outEntity] : []),
      ]),
    ];
  }, [plan, picks, outEntity]);
  const load = useHistorySeries(entities, from, to, {
    points: 240,
    enabled: hours !== null && entities.length > 0,
  });
  const history = useMemo(() => {
    if (!load.bundle) return null;
    return leakOverRange({
      plan,
      from,
      to,
      series: toStepSeriesMap(load.bundle.series),
      tInEntity: (id) => picks[id]?.temperature?.ids[0],
      tOutEntity: outEntity,
      fallbackTOut: outdoorNow(useStore.getState().states),
      settings: resolveThermal(plan),
    });
  }, [load.bundle, plan, from, to, picks, outEntity]);
  return { history, loading: load.status === 'loading', error: load.error, retry: load.retry };
}
