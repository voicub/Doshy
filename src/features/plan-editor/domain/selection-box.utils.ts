import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { WALL_CUT_H, WALL_T } from '@/features/plans/domain/geometry.utils';
import { elevationOf, floorY, levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Plan, Sel } from '@/features/plans/domain/plan.model';
import { itemExtent } from './edit-math.utils';

/** The oriented box a selection occupies: centre (plan x, z), base and top heights in world metres (surface included), the height `lv` of the surface it stands on (level floor, or the ground for an item outside), size along its own x / z, rotation in degrees (clockwise in plan). */
export type Box = {
  x: number;
  z: number;
  y0: number;
  y1: number;
  lv: number;
  w: number;
  d: number;
  rot: number;
};

export function boxOf(plan: Plan, s: Sel): Box | null {
  if (!s) return null;
  const lvOf = (e: { level?: string }) => elevationOf(plan, levelIdOf(plan, e));
  if (s.type === 'item') {
    const it = plan.items.find((i) => i.id === s.id);
    const def = it && CATALOG[it.kind];
    if (!it || !def) return null;
    const lv = floorY(plan, it);
    const { y0, y1 } = itemExtent(def, it, def.solid ? WALL_CUT_H : undefined);
    return { x: it.x, z: it.y, y0: y0 + lv, y1: y1 + lv, lv, w: it.w, d: it.d, rot: it.rot };
  }
  if (s.type === 'room') {
    const r = plan.rooms.find((x) => x.id === s.id);
    if (!r) return null;
    const lv = lvOf(r);
    return {
      x: r.x + r.w / 2,
      z: r.y + r.h / 2,
      y0: lv + 0.06,
      y1: lv + 0.1,
      lv,
      w: r.w,
      d: r.h,
      rot: 0,
    };
  }
  if (s.type === 'opening') {
    const o = plan.openings.find((x) => x.id === s.id);
    const w = o && plan.walls.find((x) => x.id === o.wallId);
    if (!o || !w) return null;
    const lv = lvOf(w);
    const high = o.sill >= WALL_CUT_H;
    return {
      x: w.a.x + (w.b.x - w.a.x) * o.t,
      z: w.a.y + (w.b.y - w.a.y) * o.t,
      y0: lv + (high ? o.sill : 0),
      y1: lv + (high ? o.sill + o.height : Math.min(o.sill + o.height, WALL_CUT_H)),
      lv,
      w: o.width,
      d: (w.thickness ?? WALL_T) + 0.04,
      rot: (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI,
    };
  }
  return null;
}
