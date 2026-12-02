import { useMemo, useRef } from 'react';
import { useNow } from '@/core/hooks/use-now';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import { useOccupancySettings } from '@/features/occupancy/application/occupancy.store';
import type { HouseOccupancy } from '@/features/occupancy/domain/occupancy.model';
import { computeOccupancy } from '@/features/occupancy/domain/occupancy.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { usePresenceView } from '@/features/presence/application/use-presence-view';
import { useTimeCursor } from '@/features/time-machine/application/time-cursor.store';

/** How often the live picture is recomputed: sensors that went quiet fade with time, nothing else changes between polls. */
const LIVE_TICK_MS = 10_000;

export type OccupancyView = HouseOccupancy & {
  /** The moment this describes (ms): now, or the instant a replay shows. */
  now: number;
  /** A replay shows a past moment. */
  past: boolean;
};

/** Who is where: the fused house at the clock (live) or at the replay cursor. A new object on every poll, tick and cursor step: for the lists. */
export function useOccupancy(): OccupancyView {
  const at = useTimeCursor((s) => s.at);
  const tick = useNow(LIVE_TICK_MS, at === null);
  const now = at ?? tick;
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const areas = useAreas((s) => s.areas);
  const entityArea = useAreas((s) => s.entityArea);
  const resolutions = usePresenceView();
  const privacy = useOccupancySettings((s) => s.privacy);
  const hold = useOccupancySettings((s) => s.hold);
  const anonymous = useOccupancySettings((s) => s.anonymous);
  return useMemo(() => {
    const house = computeOccupancy({
      plan,
      states,
      areas,
      entityArea,
      resolutions,
      settings: { privacy, hold, anonymous },
      now,
    });
    return { ...house, now, past: at !== null };
  }, [plan, states, areas, entityArea, resolutions, privacy, hold, anonymous, now, at]);
}

/** The figures the 3D scene draws change only when somebody moves, appears or fades a step: a new object then, the same one otherwise (no re-render per tick). */
const alphaBand = (c: number): number => (c >= 0.7 ? 2 : c >= 0.4 ? 1 : 0);
const key = (h: HouseOccupancy): string =>
  JSON.stringify([
    h.occupants.map((o) => [o.id, o.kind, o.roomId, alphaBand(o.confidence), o.name]),
    h.rooms
      .filter((r) => r.count > 0)
      .map((r) => [
        r.roomId,
        r.count,
        r.anchor,
        r.targets.map((t) => [Math.round(t.x * 10), Math.round(t.y * 10)]),
      ]),
  ]);

export function useOccupancyFigures(): HouseOccupancy {
  const view = useOccupancy();
  const shown = useRef<{ key: string; house: HouseOccupancy } | null>(null);
  const k = key(view);
  if (shown.current?.key !== k) shown.current = { key: k, house: view };
  return shown.current.house;
}
