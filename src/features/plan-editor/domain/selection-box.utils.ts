import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { WALL_CUT_H, WALL_T } from '@/features/plans/domain/geometry.utils';
import { elevationOf, floorY, levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Plan, Sel } from '@/features/plans/domain/plan.model';
import {
  hasTilt,
  tiltBounds,
  tiltPose,
  type TiltPose,
} from '@/features/plans/domain/item-tilt.utils';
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
  /** A tilted piece only: its pose, so its outline is drawn tilted like the piece (`y0` and `y1` still hold its lowest and highest point; every other use of the box keeps the yaw footprint). */
  tilted?: { pose: TiltPose; elev: number; h: number };
};

export function boxOf(plan: Plan, s: Sel): Box | null {
  if (!s) return null;
  const lvOf = (e: { level?: string }) => elevationOf(plan, levelIdOf(plan, e));
  if (s.type === 'item') {
    const it = plan.items.find((i) => i.id === s.id);
    const def = it && CATALOG[it.kind];
    if (!it || !def) return null;
    const lv = floorY(plan, it);
    const tb = hasTilt(it) ? tiltBounds(it) : null; // a tilted piece: its y range is its lowest to highest point; the footprint stays the yaw footprint (docs/plan-editor.md)
    const e = it.elev ?? 0;
    const { y0, y1 } = tb
      ? { y0: e + tb.y0, y1: e + tb.y1 }
      : itemExtent(def, it, def.solid ? WALL_CUT_H : undefined);
    return {
      x: it.x,
      z: it.y,
      y0: y0 + lv,
      y1: y1 + lv,
      lv,
      w: it.w,
      d: it.d,
      rot: it.rot,
      ...(tb ? { tilted: { pose: tiltPose(it), elev: e, h: it.h } } : {}),
    };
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

/** The upright box (not turned) that holds all of `boxes`, or null for none: the outline of several pieces together. */
export function unionBox(boxes: readonly Box[]): Box | null {
  if (!boxes.length) return null;
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const b of boxes) {
    const a = (b.rot * Math.PI) / 180;
    const hx = (Math.abs(Math.cos(a)) * b.w + Math.abs(Math.sin(a)) * b.d) / 2;
    const hz = (Math.abs(Math.sin(a)) * b.w + Math.abs(Math.cos(a)) * b.d) / 2;
    [x0, x1] = [Math.min(x0, b.x - hx), Math.max(x1, b.x + hx)];
    [z0, z1] = [Math.min(z0, b.z - hz), Math.max(z1, b.z + hz)];
  }
  return {
    x: (x0 + x1) / 2,
    z: (z0 + z1) / 2,
    y0: Math.min(...boxes.map((b) => b.y0)),
    y1: Math.max(...boxes.map((b) => b.y1)),
    lv: Math.min(...boxes.map((b) => b.lv)),
    w: x1 - x0,
    d: z1 - z0,
    rot: 0,
  };
}
