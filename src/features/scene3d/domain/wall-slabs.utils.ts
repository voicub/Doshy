import { WALL_CUT_H, WALL_H, WALL_T } from '@/features/plans/domain/geometry.utils';
import { isSeeThroughFence, wallHeight } from '@/features/garden/domain/fences.utils';
import { elevationOf, levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { Slab } from './occlusion.utils';
import type { WallCut } from './wall-facing.utils';

/** The plan's walls as slabs for the behind-a-wall test: full height, or the cut-away height on the storey being worked on (every wall with Cut-away on, the cut ones with it off: `auto`; never a wall in `held`, the walls that carry a device); glass lets you see through; hidden storeys draw none. */
export function wallSlabs(
  plan: Plan,
  cutaway: boolean,
  auto: ReadonlyMap<string, WallCut> | undefined,
  activeId: string,
  visible: Record<string, boolean>,
  held?: ReadonlySet<string>,
): Slab[] {
  const out: Slab[] = [];
  for (const w of plan.walls) {
    const lv = levelIdOf(plan, w);
    const dx = w.b.x - w.a.x;
    const dz = w.b.y - w.a.y;
    const len = Math.hypot(dx, dz);
    if (visible[lv] === false || isSeeThroughFence(w.style) || len < 1e-6) continue;
    const y0 = elevationOf(plan, lv);
    const low = lv === activeId && !held?.has(w.id) && (cutaway || auto?.get(w.id) === 'cut');
    out.push({
      x: w.a.x,
      z: w.a.y,
      ux: dx / len,
      uz: dz / len,
      len,
      r: (w.thickness ?? WALL_T) / 2,
      y0,
      y1: y0 + Math.min(wallHeight(w, WALL_H), low ? WALL_CUT_H : Infinity),
    });
  }
  return out;
}
