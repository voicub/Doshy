import { useEffect, useMemo, useRef, useState } from 'react';
import { getInjection } from '@/core/di/container';
import { useQuality } from '@/core/lib/quality.store';
import '@/features/models/domain/models.module';
import type { BudgetLine, PlanBudget } from '@/features/models/domain/model-finder.model';
import { planBudget } from '@/features/models/domain/model-budget.utils';
import { drawnBudget, type DrawnBudget } from '@/features/models/domain/model-drawn.utils';
import type { IModelStats } from '@/features/models/domain/model-stats.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { useDrawnModels } from './model-drawn.store';

export type BudgetModel = { id: string; name: string; copies: number };

/** The meter's data: the placed worst case (`plan`), what the current view draws and the per-model lines (`drawn`), and the measured lines they came from. */
export type ModelBudgetView = { plan: PlanBudget; drawn: DrawnBudget; lines: BudgetLine[] };

const stats = getInjection<IModelStats>(MODELS_TYPES.Stats);

/** Draw reports are read at most this often (the scene decides on every camera step; a meter does not need more than a couple of readings a second). */
const READ_EVERY_MS = 500;

/**
 * The plan's model budget at the current quality tier: each model's cost is read through `IModelStats` (cached there), then summed by `planBudget` (every placed copy at
 * the tier's level) and `drawnBudget` (what the scene draws in the current view, from the level of detail driver's reports). The last answer stays until the next is
 * ready, so the meter never blinks; null until the first one and for a plan without models.
 */
export function useModelBudget(lines: readonly BudgetModel[]): ModelBudgetView | null {
  const tier = useQuality((s) => s.tier);
  const [measured, setMeasured] = useState<BudgetLine[] | null>(null);
  const latest = useRef(lines);
  latest.current = lines;
  const key = lines.map((l) => `${l.id}:${l.copies}:${l.name}`).join('|');

  useEffect(() => {
    let live = true;
    const wanted = latest.current;
    void Promise.all(
      wanted.map(async (l) => ({ ...l, stats: await stats.stats(l.id).catch(() => null) })),
    ).then((got) => live && setMeasured(got));
    return () => {
      live = false;
    };
  }, [key]);

  const [reports, setReports] = useState(() => useDrawnModels.getState().copies);
  useEffect(() => {
    let timer: number | undefined;
    const unsubscribe = useDrawnModels.subscribe(() => {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        setReports(useDrawnModels.getState().copies);
      }, READ_EVERY_MS);
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  return useMemo(
    () =>
      lines.length && measured?.length
        ? {
            plan: planBudget(measured, tier),
            drawn: drawnBudget(measured, reports, tier),
            lines: measured,
          }
        : null,
    [lines.length, measured, reports, tier],
  );
}
