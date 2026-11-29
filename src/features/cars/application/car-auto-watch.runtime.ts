import { useCarModels } from './car-model.store';
import { carIdsOf, freshCarKinds } from '@/features/cars/domain/car-auto.utils';
import { useStore } from '@/features/plans/application/plans.store';

/**
 * "Fetch a real model automatically when I place a car" (off by default): when one or two new cars appear in the plan and the setting is on,
 * the car's catalogue model gets its automatic pick. A plan that arrives from storage, the server or an import adds many items at once and
 * during start-up, so only small, later changes count. A car whose automatic pick already failed this session is not retried by itself.
 */
const SETTLE_MS = 6000;

let seen: Set<string> | null = null;
const startedAt = Date.now();

if (typeof window !== 'undefined') {
  useStore.subscribe((s, prev) => {
    if (s.plan.items === prev.plan.items) return;
    const before = seen;
    seen = carIdsOf(s.plan.items);
    if (!before || Date.now() - startedAt < SETTLE_MS || !useCarModels.getState().autoFetch) return;
    const kinds = freshCarKinds(s.plan.items, before, useCarModels.getState().models);
    if (!kinds.length) return;
    void import('./car-auto.store').then(({ useCarJobs }) => {
      const { jobs, actions } = useCarJobs.getState();
      for (const k of kinds) if (!jobs[k]) actions.upgradeCar(k);
    });
  });
  seen = carIdsOf(useStore.getState().plan.items);
}
