import { WALL_H, WALL_T, normalizeOpening, wallLen } from '@/features/plans/domain/geometry.utils';
import { wallHeight } from '@/features/garden/domain/fences.utils';
import { inside } from './plan-ops-scope.utils';
import type { Plan, Room } from '@/features/plans/domain/plan.model';

/** Shortest wall the length field accepts (metres). */
const MIN_WALL = 0.1;

/**
 * Set a wall's length by moving its b end along the wall's own direction. Its doors and windows keep their distance
 * from the a end (and are squeezed to fit when the wall gets shorter).
 */
export function resizeWall(plan: Plan, wallId: string, len: number): Plan {
  const wall = plan.walls.find((w) => w.id === wallId);
  const old = wall ? wallLen(wall) : 0;
  if (!wall || !(len >= MIN_WALL) || old === 0) return plan;
  const k = len / old;
  const b = { x: wall.a.x + (wall.b.x - wall.a.x) * k, y: wall.a.y + (wall.b.y - wall.a.y) * k };
  return {
    ...plan,
    walls: plan.walls.map((w) => (w.id === wallId ? { ...w, b } : w)),
    openings: plan.openings.map((o) =>
      o.wallId === wallId
        ? normalizeOpening({ ...o, t: (o.t * old) / len }, len, wallHeight(wall, WALL_H))
        : o,
    ),
  };
}

const COMPASS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
];
/** How far either side of a wall is sampled to see which side is inside a room (metres past the wall face). */
const SIDE_PROBE = WALL_T / 2 + 0.15;

/**
 * Compass direction an exterior door or window looks out to: the wall side NOT inside any room rectangle, converted with
 * the plan's `bearing` (compass bearing of plan-up; plan-right is bearing + 90). Null when both sides or neither are inside a room.
 */
export function outwardFacing(
  plan: Plan,
  wallId: string,
  t: number,
): { deg: number; label: string } | null {
  const w = plan.walls.find((x) => x.id === wallId);
  const len = w ? wallLen(w) : 0;
  if (!w || len === 0) return null;
  const c = { x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t };
  const n = { x: (w.b.y - w.a.y) / len, y: -(w.b.x - w.a.x) / len };
  const roomed = (s: 1 | -1) =>
    plan.rooms.some((r) =>
      inside(r, { x: c.x + n.x * SIDE_PROBE * s, y: c.y + n.y * SIDE_PROBE * s }),
    );
  const a = roomed(1);
  if (a === roomed(-1)) return null;
  const out = a ? { x: -n.x, y: -n.y } : n;
  const deg =
    Math.round(
      ((((plan.bearing ?? 0) + (Math.atan2(out.x, -out.y) * 180) / Math.PI) % 360) + 360) % 360,
    ) % 360;
  return { deg, label: `${COMPASS[Math.round(deg / 22.5) % 16]} ${deg}` };
}

/** The rooms on the left and right side of a wall at `t` (walking a to b, y down), or null where no room is. */
export function wallSides(
  plan: Plan,
  wallId: string,
  t: number,
): { left: Room | null; right: Room | null } {
  const w = plan.walls.find((x) => x.id === wallId);
  const len = w ? wallLen(w) : 0;
  if (!w || len === 0) return { left: null, right: null };
  const c = { x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t };
  const n = { x: (w.b.y - w.a.y) / len, y: -(w.b.x - w.a.x) / len }; // left normal in plan view
  const at = (s: number) => {
    const p = { x: c.x + n.x * SIDE_PROBE * s, y: c.y + n.y * SIDE_PROBE * s };
    return plan.rooms.filter((r) => inside(r, p)).sort((a, b) => a.w * a.h - b.w * b.h)[0] ?? null;
  };
  return { left: at(1), right: at(-1) };
}
