import { useStore } from '@/features/plans/application/plans.store';
import { withTrace } from '@/features/trace/domain/trace.utils';
import type { Trace } from '@/features/plans/domain/design-types.model';

/** Sets (or, with null, removes) the plan's floor plan image: one undo step. Inside a drag (`beginEdit`) it joins that step. */
export const putTrace = (trace: Trace | null) =>
  useStore.getState().editPlan((p) => withTrace(p, trace));
