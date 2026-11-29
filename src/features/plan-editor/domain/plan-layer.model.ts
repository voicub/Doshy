import type { Frame } from '@/features/plans/domain/plan-view.utils';
import type { Plan } from '@/features/plans/domain/plan.model';

/** What every plan tool layer (Measure, Notes, Utilities) is given: the active level's plan, the visible rectangle and the plan editor's scales. */
export type LayerProps = {
  plan: Plan;
  activeLevel: string;
  vb: Frame;
  u: number;
  px: number;
  dpx: number;
  touch: number;
};
