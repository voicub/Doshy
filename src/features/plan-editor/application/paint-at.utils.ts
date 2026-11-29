import { groundAt, paintGround, sampleGround } from '@/features/garden/domain/ground.utils';
import { activeLevelId, planOfLevel } from '@/features/plans/domain/levels.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { paintHit, pickSurface, sampleHit } from '@/features/polyhaven/domain/materials.utils';
import type { Pt } from '@/features/plans/domain/plan.model';
import { usePaint } from './paint.store';

/** How far from a wall's edge (metres) a click still counts as on the wall: 8 screen pixels, never less than 12 cm. */
export const paintReach = (px: number) => Math.max(0.12, 8 * px);

/**
 * One touch of the paint bucket at plan point `p`: lay the current brush on the wall face or room under it (Shift: both faces of a wall), else on the
 * garden area or path under it, or with Alt pick the brush up from it (the eyedropper). Called inside the caller's gesture, so a click or a whole drag is one undo step.
 */
export function paintAt(p: Pt, mods: { altKey: boolean; shiftKey: boolean }, px: number) {
  const s = useStore.getState();
  const hit = pickSurface(planOfLevel(s.plan, activeLevelId(s)), p, paintReach(px));
  const ground = hit ? null : groundAt(s.plan, p);
  if (!hit && !ground) return;
  const paint = usePaint.getState();
  if (mods.altKey) {
    const picked = hit ? sampleHit(s.plan, hit) : ground && sampleGround(s.plan, ground);
    if (picked) {
      paint.setBrush(picked);
      paint.remember(picked.color);
    }
    return;
  }
  s.editPlan((plan) =>
    hit
      ? paintHit(plan, hit, paint.brush, mods.shiftKey)
      : ground
        ? paintGround(plan, ground, paint.brush)
        : plan,
  );
  paint.remember(paint.brush.color);
}
