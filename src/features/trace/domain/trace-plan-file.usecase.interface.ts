import type { Plan } from '@/features/plans/domain/plan.model';
import type { PlanFileParts } from '@/features/plans/domain/plan-file.utils';
import type { TraceImageBlock } from '@/features/plans/domain/plan-trace-file.utils';

export interface ITracePlanFileUseCase {
  /** The plan's floor plan image for its file, or null when it has none or the server cannot give it now. */
  imageFor(plan: Plan): Promise<TraceImageBlock | null>;
  /** A plan file's plan with its picture restored on this server; when that is not possible the plan comes back without `trace` and `note` says why. */
  restore(parts: PlanFileParts): Promise<{ plan: Plan; note: string | null }>;
}
