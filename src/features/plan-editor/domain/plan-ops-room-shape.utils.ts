import { WALL_T } from '@/features/plans/domain/geometry.utils';
import { shellWalls } from '@/features/garden/domain/fences.utils';
import { uid } from '@/core/utils/uid.utils';
import { onRoomLevel } from './plan-ops-scope.utils';
import type { Plan, Pt, Wall } from '@/features/plans/domain/plan.model';

/** Give a room new inside dimensions (its east/south walls move), on the room's own level. */
export const resizeRoom = (plan: Plan, roomId: string, w: number, h: number): Plan =>
  onRoomLevel(plan, roomId, (p) => resizeRoomOnLevel(p, roomId, w, h));

/** A room's floor rectangle can be a few centimetres off its wall centrelines (walls have thickness), so edge matching allows this much slack. */
const EDGE_TOL = 0.15;

/**
 * Give a room new inside dimensions by moving its east and south walls (and the corners of the walls that meet them),
 * so typing a measurement changes the real walls, not just the floor tint. Furniture stays where it is.
 */
function resizeRoomOnLevel(plan: Plan, roomId: string, w: number, h: number): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room || !(w > 0) || !(h > 0)) return plan;
  const dw = w - room.w;
  const dh = h - room.h;
  const east = room.x + room.w;
  const south = room.y + room.h;
  const moveEnd = (p: Pt): Pt => {
    const onEast =
      Math.abs(p.x - east) <= EDGE_TOL && p.y >= room.y - EDGE_TOL && p.y <= south + EDGE_TOL;
    const onSouth =
      Math.abs(p.y - south) <= EDGE_TOL && p.x >= room.x - EDGE_TOL && p.x <= east + EDGE_TOL;
    return { x: p.x + (onEast ? dw : 0), y: p.y + (onSouth ? dh : 0) };
  };
  return {
    ...plan,
    rooms: plan.rooms.map((r) => (r.id === roomId ? { ...r, w, h } : r)),
    walls: plan.walls.map((wall) => ({ ...wall, a: moveEnd(wall.a), b: moveEnd(wall.b) })),
  };
}

/** Uncovered stretches of the segment a-b (axis-aligned) that no existing wall lies along, ignoring slivers shorter than a doorway frame. */
function uncovered(walls: Wall[], a: Pt, b: Pt): [number, number][] {
  const axis = a.y === b.y ? 'x' : 'y';
  const cross = axis === 'x' ? 'y' : 'x';
  const spans = walls
    .filter(
      (w) =>
        Math.abs(w.a[cross] - a[cross]) <= EDGE_TOL && Math.abs(w.b[cross] - a[cross]) <= EDGE_TOL,
    )
    .map((w): [number, number] => [Math.min(w.a[axis], w.b[axis]), Math.max(w.a[axis], w.b[axis])])
    .sort((p, q) => p[0] - q[0]);
  const gaps: [number, number][] = [];
  let cur = a[axis];
  for (const [s, e] of spans) {
    if (s - cur > MIN_GAP) gaps.push([cur, Math.min(s, b[axis])]);
    cur = Math.max(cur, e);
    if (cur >= b[axis]) break;
  }
  if (b[axis] - cur > MIN_GAP) gaps.push([cur, b[axis]]);
  return gaps;
}
const MIN_GAP = 0.2;

/**
 * Close a room with walls: the four edges of its rectangle, pushed out by half a wall thickness so the floor stays the
 * inside dimension. Edges that already have a wall are skipped; a partly walled edge only gets the missing stretch.
 */
function createRoomWallsOnLevel(plan: Plan, roomId: string, newId: () => string): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return plan;
  const h = WALL_T / 2;
  const [x0, y0, x1, y1] = [room.x - h, room.y - h, room.x + room.w + h, room.y + room.h + h];
  const edges: [Pt, Pt][] = [
    [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
    ],
    [
      { x: x1, y: y0 },
      { x: x1, y: y1 },
    ],
    [
      { x: x0, y: y1 },
      { x: x1, y: y1 },
    ],
    [
      { x: x0, y: y0 },
      { x: x0, y: y1 },
    ],
  ];
  const added = edges.flatMap(([a, b]) => {
    const axis = a.y === b.y ? 'x' : 'y';
    return uncovered(shellWalls(plan.walls), a, b).map(([g0, g1]): Wall => ({
      id: newId(),
      a: { ...a, [axis]: g0 },
      b: { ...b, [axis]: g1 },
      style: 'plaster',
      ...(room.level ? { level: room.level } : {}),
    }));
  });
  return added.length ? { ...plan, walls: [...plan.walls, ...added] } : plan;
}

/** Add the walls missing around a room, on the room's level. */
export const createRoomWalls = (plan: Plan, roomId: string, newId: () => string = uid): Plan =>
  onRoomLevel(plan, roomId, (p) => createRoomWallsOnLevel(p, roomId, newId));
