import { CATALOG, type Def } from '@/features/catalog/domain/catalog.utils';
import { hangsFromCeiling } from '@/features/catalog/domain/light-model-role.utils';
import { FLAT_MAX_H } from './placement.utils';
import { elevationOf, levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { isTilted } from '@/features/plans/domain/item-tilt.utils';
import { isMounted } from '@/features/racks/domain/rack-consumers.utils';
import { deskLift } from '@/features/standing-desk/domain/desk-height.utils';

/** A part must cover at least this share of its piece's footprint to count as a surface (a worktop, a mattress, a seat), not a rail or a backrest. */
const SURFACE_SHARE = 0.35;
/** Nothing perches on a piece taller than this (a wardrobe top is out of reach). */
const MAX_PERCH = 2.3;
/** A piece this close to the top under it is riding it. */
const RIDE_EPS = 0.002;

const tops = new WeakMap<Def, number | null>();

/**
 * Height above a catalog piece's base of its highest flat top (a worktop, a table top, a mattress, a seat, the top shelf), or null when it has none
 * (a lamp, a plant, a wall piece): the plain, unrotated parts that cover a good share of the footprint, details left out.
 */
export function surfaceTop(def: Def): number | null {
  const seen = tops.get(def);
  if (seen !== undefined) return seen;
  const area = def.w * def.d;
  let top: number | null = null;
  for (const p of def.parts) {
    if (p.r || p.detail || p.veg || p.lathe || p.shape === 'sph') continue;
    const cover = p.shape === 'cyl' ? (Math.PI / 4) * p.s[0] * p.s[0] : p.s[0] * p.s[2];
    if (cover < area * SURFACE_SHARE) continue;
    const y = p.p[1] + p.s[1] / 2;
    if (top === null || y > top) top = y;
  }
  tops.set(def, top);
  return top;
}

/** Is the point inside the item's footprint (turned `rot` degrees clockwise about its centre)? */
export function covers(
  it: Pick<Item, 'x' | 'y' | 'w' | 'd' | 'rot'>,
  x: number,
  y: number,
): boolean {
  const a = (it.rot * Math.PI) / 180;
  const dx = x - it.x;
  const dy = y - it.y;
  const u = dx * Math.cos(a) + dy * Math.sin(a);
  const v = -dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(u) <= it.w / 2 && Math.abs(v) <= it.d / 2;
}

/** A piece another can rest on: its footprint and the height of its top above the level floor, or null when it is not one (walls, rugs, ceiling pieces, stairs, pillars, self). A height adjustable desk counts at the height it is set to. */
export function supportTop(plan: Plan, levelId: string, o: Item, exceptId?: string): number | null {
  if (o.id === exceptId || isMounted(o) || isTilted(o) || levelIdOf(plan, o) !== levelId)
    return null; // rack equipment is the rack's: nothing perches on it; a tilted piece has no flat top (item-tilt.utils.ts), so it carries nothing
  const def = CATALOG[o.kind];
  if (
    !def ||
    def.wall ||
    def.stair ||
    def.pillar ||
    def.h <= FLAT_MAX_H ||
    hangsFromCeiling(o.kind, def)
  )
    return null;
  const top = surfaceTop(def);
  if (top === null) return null;
  const y = (o.elev ?? 0) + ((top + deskLift(o, def)) * o.h) / def.h;
  return y <= MAX_PERCH ? Math.round(y * 1000) / 1000 : null;
}

/**
 * Elevation (m above its level's floor) a piece set down at (x, y) rests at: the top of the highest piece under that point, or null when nothing is.
 * Walls, ceiling and flat pieces (rugs), stairs and the piece itself never support; a supporting piece's own elevation and resize count.
 */
export function perchElev(
  plan: Plan,
  levelId: string,
  at: { x: number; y: number },
  exceptId?: string,
): number | null {
  let best: number | null = null;
  for (const o of plan.items) {
    const y = covers(o, at.x, at.y) ? supportTop(plan, levelId, o, exceptId) : null;
    if (y !== null && (best === null || y > best)) best = y;
  }
  return best;
}

/**
 * Where the pointer ray first meets the top of a piece: the point on that top and its elevation, or null when the ray reaches the floor first. In a slanted view
 * the floor point under the pointer lies far behind a counter the pointer is over, so a piece that perches aims at the tops, not at the floor.
 */
export function rayPerch(
  plan: Plan,
  levelId: string,
  ray: { o: { x: number; y: number; z: number }; d: { x: number; y: number; z: number } },
  exceptId?: string,
): { x: number; y: number; elev: number } | null {
  if (ray.d.y >= 0) return null;
  const base = elevationOf(plan, levelId);
  let best: { x: number; y: number; elev: number; t: number } | null = null;
  for (const o of plan.items) {
    const elev = supportTop(plan, levelId, o, exceptId);
    if (elev === null) continue;
    const t = (base + elev - ray.o.y) / ray.d.y;
    const x = ray.o.x + t * ray.d.x;
    const y = ray.o.z + t * ray.d.z;
    if (t > 0 && covers(o, x, y) && (!best || t < best.t)) best = { x, y, elev, t };
  }
  return best && { x: best.x, y: best.y, elev: best.elev };
}

/** Does the item's footprint reach over the piece `o`? Exact along `o`'s own axes: the item's half extent there is its half size projected on them. */
function touches(o: Item, it: Pick<Item, 'x' | 'y' | 'w' | 'd' | 'rot'>): boolean {
  const a = ((it.rot - o.rot) * Math.PI) / 180;
  const c = Math.abs(Math.cos(a));
  const s = Math.abs(Math.sin(a));
  const r = (o.rot * Math.PI) / 180;
  const dx = it.x - o.x;
  const dy = it.y - o.y;
  const u = dx * Math.cos(r) + dy * Math.sin(r);
  const v = -dx * Math.sin(r) + dy * Math.cos(r);
  return (
    Math.abs(u) <= o.w / 2 + (c * it.w + s * it.d) / 2 &&
    Math.abs(v) <= o.d / 2 + (s * it.w + c * it.d) / 2
  );
}

/**
 * The height a perching piece has once it is off every surface: the floor if it was riding one (its height is the top of a piece it still reaches over, even when
 * its centre has slid past the edge), else the height the user gave it.
 */
export function offSurface(plan: Plan, it: Item): number {
  const cur = it.elev ?? 0;
  if (cur <= 0) return 0;
  const level = levelIdOf(plan, it);
  const riding = plan.items.some((o) => {
    const top = supportTop(plan, level, o, it.id);
    return top !== null && Math.abs(top - cur) < RIDE_EPS && touches(o, it);
  });
  return riding ? 0 : cur;
}
