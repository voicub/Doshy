// Occupancy, step four: where each figure stands. A radar target gives a real position (quantised to a decimetre so sensor noise does not move the figure). Otherwise the figure
// stands near the sensor that fired last, on free floor, away from the walls and from everybody else; with no sensor to go by it stands where the presence feature
// would put it (src/features/presence/domain/presence-walk.utils.ts). Pure.
import { cellPt, nearestFree, type Grid } from '@/features/ambient/domain/vacuum-grid.utils';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Plan, Pt } from '@/features/plans/domain/plan.model';
import { hash32 } from '@/features/presence/domain/presence-settings.model';
import {
  APART,
  SNAP_M,
  roomMask,
  spotsIn,
  type Rect,
} from '@/features/presence/domain/presence-walk.utils';
import type { Occupant, RoomOccupancy } from './occupancy.model';

const QUANT = 0.1;
const TRIES = 10;
const RING = 0.6;

const quant = (p: Pt): Pt => ({
  x: Math.round(p.x / QUANT) * QUANT,
  y: Math.round(p.y / QUANT) * QUANT,
});
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Free spots around an anchor, one per id: the anchor itself first, then rings of 0.6 m, each snapped to free floor and kept apart from the people already standing. */
export function spotsAround(
  g: Grid,
  room: Rect,
  anchor: Pt,
  ids: readonly string[],
  taken: readonly Pt[],
): Map<string, Pt> {
  const mask = roomMask(g, room);
  const out = new Map<string, Pt>();
  const used = [...taken];
  for (const id of ids) {
    let first: Pt | undefined;
    let spot: Pt | undefined;
    for (let k = 0; k < TRIES && !spot; k++) {
      const ring = Math.ceil(k / 4);
      const a = ((hash32(`${id}#${k}`) % 628) / 100) * (k > 0 ? 1 : 0);
      const cand =
        k === 0
          ? anchor
          : { x: anchor.x + Math.cos(a) * RING * ring, y: anchor.y + Math.sin(a) * RING * ring };
      const c = nearestFree(g, cand, SNAP_M, mask);
      if (c < 0) continue;
      const p = cellPt(g, c);
      first ??= p;
      if (used.every((u) => dist(u, p) >= APART)) spot = p;
    }
    const at = spot ?? first ?? anchor;
    used.push(at);
    out.set(id, at);
  }
  return out;
}

/** Give the room's figures the radar targets, nearest to where they stood before first (`prev`), then in a stable order. Returns what is left over. */
function takeTargets(
  list: readonly Occupant[],
  targets: readonly Pt[],
  prev: ReadonlyMap<string, Pt>,
  out: Map<string, Pt>,
  tracked: Set<string>,
): Occupant[] {
  const free = targets.map(quant).sort((a, b) => a.x - b.x || a.y - b.y);
  const rest: Occupant[] = [];
  // those who stood somewhere before choose first, so a newcomer never takes the target of somebody already tracked
  const byMemory = [...list].sort((a, b) => Number(prev.has(b.id)) - Number(prev.has(a.id)));
  for (const o of byMemory) {
    if (!free.length) {
      rest.push(o);
      continue;
    }
    const was = prev.get(o.id);
    let best = 0;
    if (was) free.forEach((p, i) => dist(p, was) < dist(free[best], was) && (best = i));
    out.set(o.id, free.splice(best, 1)[0]);
    tracked.add(o.id);
  }
  return rest;
}

export type Placement = {
  /** Where every figure stands, by id. */
  at: Map<string, Pt>;
  /** The figures whose position is a radar target (they follow the body and glide). */
  tracked: Set<string>;
};

/** Where every figure stands. `gridFor` is the floor grid of a storey (null while there is none): without it a figure stands in the middle of its room. */
export function placeOccupants(
  occupants: readonly Occupant[],
  rooms: ReadonlyMap<string, RoomOccupancy>,
  plan: Pick<Plan, 'rooms' | 'levels'>,
  gridFor: (level: string) => Grid | null,
  prev: ReadonlyMap<string, Pt> = new Map(),
): Placement {
  const out = new Map<string, Pt>();
  const tracked = new Set<string>();
  const byRoom = new Map<string, Occupant[]>();
  for (const o of occupants) byRoom.set(o.roomId, [...(byRoom.get(o.roomId) ?? []), o]);
  for (const [roomId, list] of byRoom) {
    const room = plan.rooms.find((r) => r.id === roomId);
    if (!room) continue;
    const ordered = [...list].sort((a, b) => (a.id < b.id ? -1 : 1));
    const occ = rooms.get(roomId);
    const rest = takeTargets(ordered, occ?.targets ?? [], prev, out, tracked);
    if (!rest.length) continue;
    const grid = gridFor(levelIdOf(plan, room));
    const ids = rest.map((o) => o.id);
    const taken = [...out.values()].filter(
      (p) => p.x >= room.x && p.x <= room.x + room.w && p.y >= room.y && p.y <= room.y + room.h,
    );
    const spots = !grid
      ? null
      : occ?.anchor
        ? spotsAround(grid, room, occ.anchor, ids, taken)
        : spotsIn(grid, room, ids);
    for (const o of rest)
      out.set(o.id, spots?.get(o.id) ?? { x: room.x + room.w / 2, y: room.y + room.h / 2 });
  }
  return { at: out, tracked };
}
