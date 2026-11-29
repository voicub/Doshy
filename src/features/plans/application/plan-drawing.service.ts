import { getInjection } from '@/core/di/container';
import '@/features/plans/domain/plans.module';
import type { Plan } from '@/features/plans/domain/plan.model';
import { asPlan } from '@/features/plans/domain/plan-thumb.utils';
import type { IPlansClient } from '@/features/plans/domain/plans.http.repository.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';

/** The drawing of plan `id` as the server has it (not the copy on screen); null while the plan has no drawing yet. Failures are the errors of db-http.utils. */
export async function fetchPlanDrawing(id: number): Promise<Plan | null> {
  const reply = await getInjection<IPlansClient>(PLANS_TYPES.PlansClient).fetchPlan(id);
  return 'plan' in reply && reply.plan !== null ? asPlan(reply.plan) : null;
}
