import { uid } from '@/core/utils/uid.utils';
import { fenceDefaults, isFence } from '@/features/garden/domain/fences.utils';
import { planOfLevel } from '@/features/plans/domain/levels.utils';
import type { Trace } from '@/features/plans/domain/design-types.model';
import type { Plan, Wall, WallStyle } from '@/features/plans/domain/plan.model';
import type { Seg } from './trace-detect.utils';
import { freshWalls, toPlanSeg } from './trace-suggest.utils';

/**
 * The walls to add to `level` for the chosen suggestions: each through the image's place and scale, onto the grid, minus the ones already on that level
 * (either way round) and repeats, in the Wall tool's `style` (a fence style brings its own height and thickness), the same record `addWall` makes.
 */
export function wallsToAccept(
  plan: Plan,
  trace: Trace,
  chosen: readonly Seg[],
  level: string,
  style: WallStyle,
  newId: () => string = uid,
): Wall[] {
  const onPlan = planOfLevel(plan, level).walls.map((w) => ({ a: w.a, b: w.b }));
  const fresh = freshWalls(
    onPlan,
    chosen.flatMap((s) => toPlanSeg(s, trace) ?? []),
  );
  return fresh.map((s) => ({
    id: newId(),
    a: s.a,
    b: s.b,
    style,
    ...(isFence(style) ? fenceDefaults(style) : {}),
    level,
  }));
}
