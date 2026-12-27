import { useMemo } from 'react';
import { useQuality } from '@/core/lib/quality.store';
import { budgetLinesOf } from '@/features/catalog/domain/swap-piece-model.utils';
import { useCustom } from '@/features/catalog/application/custom.store';
import { planFit, type FitLine, type FitPlan } from '@/features/models/domain/model-fit.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useModelBudget, type ModelBudgetView } from './use-model-budget';

/** The proposals for the models of a measured budget view: each model line is joined to the piece of My pieces that draws it. Null without a view. */
export function useFitPlan(view: ModelBudgetView | null): FitPlan | null {
  const tier = useQuality((s) => s.tier);
  const pieces = useCustom((s) => s.pieces);
  return useMemo(() => {
    if (!view) return null;
    const lines = view.lines.flatMap((l): FitLine[] => {
      const piece = pieces.find((p) => p.model?.id === l.id);
      return piece
        ? [
            {
              ...l,
              kind: piece.kind,
              size: { w: piece.w, d: piece.d, h: piece.h },
              ...(piece.optimise ? { optimise: piece.optimise } : {}),
            },
          ]
        : [];
    });
    return planFit(lines, view.drawn, tier);
  }, [view, pieces, tier]);
}

/**
 * Everything the Fit to budget dialog shows, built from the active plan without the My pieces drawer: the measured budget, the proposals and the
 * optimised pieces the plan uses (each can be restored). `settled` is false while the measurement is older than the plan (a piece just changed its model).
 */
export function useHomeFit() {
  const pieces = useCustom((s) => s.pieces);
  const items = useStore((s) => s.plan.items);
  const lines = useMemo(() => budgetLinesOf(pieces, items), [pieces, items]);
  const view = useModelBudget(lines);
  const fit = useFitPlan(view);
  const settled =
    !lines.length ||
    (!!view &&
      view.lines.length === lines.length &&
      lines.every((l) => view.lines.some((m) => m.id === l.id && m.copies === l.copies)));
  const optimised = useMemo(
    () => pieces.filter((p) => p.optimise && lines.some((l) => l.id === p.model?.id)),
    [pieces, lines],
  );
  return { view, fit, settled, optimised, hasModels: lines.length > 0 };
}
