import { useEffect, useRef, useState } from 'react';
import { getInjection } from '@/core/di/container';
import { useQuality } from '@/core/lib/quality.store';
import '@/features/models/domain/models.module';
import type { PlanBudget } from '@/features/models/domain/model-finder.model';
import { planBudget } from '@/features/models/domain/model-budget.utils';
import type { IModelStats } from '@/features/models/domain/model-stats.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';

export type BudgetModel = { id: string; name: string; copies: number };

const stats = getInjection<IModelStats>(MODELS_TYPES.Stats);

/**
 * The plan's model budget at the current quality tier: each model's cost is read through `IModelStats` (cached there), then summed by `planBudget`.
 * The last answer stays until the next is ready, so the meter never blinks; null until the first one and for a plan without models.
 */
export function useModelBudget(lines: readonly BudgetModel[]): PlanBudget | null {
  const tier = useQuality((s) => s.tier);
  const [budget, setBudget] = useState<PlanBudget | null>(null);
  const latest = useRef(lines);
  latest.current = lines;
  const key = lines.map((l) => `${l.id}:${l.copies}:${l.name}`).join('|');

  useEffect(() => {
    let live = true;
    const wanted = latest.current;
    void Promise.all(
      wanted.map(async (l) => ({ ...l, stats: await stats.stats(l.id).catch(() => null) })),
    ).then((measured) => live && setBudget(measured.length ? planBudget(measured, tier) : null));
    return () => {
      live = false;
    };
  }, [key, tier]);

  return lines.length ? budget : null;
}
