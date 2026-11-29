import { planBounds, type Bounds } from '@/features/plans/domain/geometry.utils';
import { planOfLevel } from '@/features/plans/domain/levels.utils';
import { activeLevelId } from '@/features/plans/domain/levels.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';

/** The active level's plan, read from the store at call time (for event handlers). */
export const lvPlan = (): Plan => {
  const s = useStore.getState();
  return planOfLevel(s.plan, activeLevelId(s));
};

/** Bounds of the active level, or of every level while that level is still empty. */
export const levelBounds = (): Bounds | null =>
  planBounds(lvPlan()) ?? planBounds(useStore.getState().plan);
