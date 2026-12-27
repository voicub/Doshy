'use client';
import dynamic from 'next/dynamic';
import { useModelFitUi } from '@/features/models/application/model-fit-ui.store';

// loaded the first time the dialog opens: the dialog, the planner and (when Apply runs) the optimiser stay out of the first-load bundle
const ModelFitDialog = dynamic(() => import('@/features/models/presentation/model-fit-dialog'), {
  loading: () => null,
});

/** Shows the Fit to budget dialog when the budget meter's button or the Optimise my home tool asked for it. */
export default function ModelFitHost() {
  const open = useModelFitUi((s) => s.open);
  return open ? <ModelFitDialog onClose={() => useModelFitUi.getState().close()} /> : null;
}
