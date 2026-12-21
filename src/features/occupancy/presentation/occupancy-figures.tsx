'use client';
import { useMemo, useRef } from 'react';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { TIER_ORDER, useQuality } from '@/core/lib/quality.store';
import { buildGrid, type Grid } from '@/features/ambient/domain/vacuum-grid.utils';
import { useActivityGlyphs } from '@/features/health/application/use-activity-glyphs';
import { useOccupancyFigures } from '@/features/occupancy/application/use-occupancy';
import { placeOccupants } from '@/features/occupancy/domain/occupancy-place.utils';
import { elevationOf, levelIdOf } from '@/features/plans/domain/levels.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan, Pt } from '@/features/plans/domain/plan.model';
import { usePresence } from '@/features/presence/application/presence.store';
import { colorOf, letterOf, prefsOf } from '@/features/presence/domain/presence-settings.model';
import PresenceAvatar, { type Placed } from '@/features/presence/presentation/presence-avatar';
import { useLevelVisibility } from '@/features/scene3d/application/use-level';

const FIGURE_FROM = TIER_ORDER.indexOf('medium');
const ANON_COLOR = '#aab4be';
/** Opacity by how sure we are: solid, fading (a guess or a sensor that went quiet), ghost. */
const ALPHA = [0.45, 0.7, 1] as const;
const band = (c: number): number => (c >= 0.7 ? 2 : c >= 0.4 ? 1 : 0);

function Figures() {
  const house = useOccupancyFigures();
  const activity = useActivityGlyphs();
  const prefs = usePresence((s) => s.people);
  const walls = useStore((s) => s.plan.walls);
  const openings = useStore((s) => s.plan.openings);
  const rooms = useStore((s) => s.plan.rooms);
  const items = useStore((s) => s.plan.items);
  const voids = useStore((s) => s.plan.voids);
  const levels = useStore((s) => s.plan.levels);
  const figure = useQuality((s) => TIER_ORDER.indexOf(s.tier) >= FIGURE_FROM); // Balanced and up: a 3D figure; Light and Eco: a flat disc
  const calm = useReducedMotion();
  const { visible } = useLevelVisibility();
  const before = useRef<Map<string, Pt>>(new Map());

  const plan = useMemo<Plan>(
    () => ({ walls, openings, rooms, items, voids, levels }),
    [walls, openings, rooms, items, voids, levels],
  );
  // one floor grid per storey, built the first time somebody needs it and again only when the building changes
  const gridFor = useMemo(() => {
    const cache = new Map<string, Grid | null>();
    return (level: string): Grid | null => {
      if (!cache.has(level)) cache.set(level, buildGrid(plan, level));
      return cache.get(level) ?? null;
    };
  }, [plan]);

  const placed = useMemo<Placed[]>(() => {
    const roomsById = new Map(house.rooms.map((r) => [r.roomId, r]));
    const { at, tracked } = placeOccupants(
      house.occupants,
      roomsById,
      plan,
      gridFor,
      before.current,
    );
    before.current = at;
    return house.occupants.flatMap((o) => {
      const room = plan.rooms.find((r) => r.id === o.roomId);
      const spot = at.get(o.id);
      if (!room || !spot) return [];
      const level = levelIdOf(plan, room);
      const pf = prefsOf({ people: prefs }, o.entity ?? '');
      const named = o.kind === 'person' && o.entity && o.name;
      return [
        {
          entity: o.id,
          name: named ? (o.name ?? '') : 'Someone',
          roomName: o.roomName,
          color: named && o.entity ? colorOf(o.entity, pf) : ANON_COLOR,
          letter: named && o.name ? letterOf(o.name, pf) : '?',
          roomId: o.roomId,
          level,
          elevation: elevationOf(plan, level),
          x: spot.x,
          y: spot.y,
          anonymous: !named,
          alpha: ALPHA[band(o.confidence)],
          glide: tracked.has(o.id),
          activity: named && o.entity ? activity[o.entity] : undefined,
        },
      ];
    });
  }, [house, plan, gridFor, prefs, activity]);

  return (
    <>
      {placed.map((p) => (
        <PresenceAvatar
          key={p.entity}
          p={p}
          figure={figure}
          animate={figure && !calm}
          shown={visible[p.level] !== false}
          gridFor={gridFor}
        />
      ))}
    </>
  );
}

/**
 * The people of the home, drawn where the fused sensors put them (Live view and replay; see docs/occupancy.md): named people as their letter and colour,
 * anybody the sensors see but nobody can name as a grey silhouette. Off with the People in the home switch: then nothing here runs.
 */
export default function OccupancyFigures() {
  const on = usePresence((s) => s.show);
  return on ? <Figures /> : null;
}
