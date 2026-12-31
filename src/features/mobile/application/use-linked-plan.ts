'use client';
import { useEffect, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/plans/domain/plans.module';
import type { IPlansClient } from '@/features/plans/domain/plans.http.repository.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import { planViewOf } from '@/features/mobile/domain/mobile-view.utils';
import type { Plan } from '@/features/plans/domain/plan.model';

// The plan a dashboard is linked to (its rooms and Doshy scenes), read once per page and again after a minute. It is a read of the plan's saved copy on the server, whichever plan this device shows in 3D.
const FRESH_MS = 60_000;
const MAX_PLANS = 4; // a plan view is large: the oldest goes when a fifth is read
const cache = new Map<number, { at: number; plan: Plan | null }>();

/** The linked plan's rooms, furniture links and scenes; null with no link, while loading, or when the plan is gone (the cards then follow Home Assistant's areas). */
export function useLinkedPlan(planId: number | null): Plan | null {
  const [plan, setPlan] = useState<Plan | null>(
    planId === null ? null : (cache.get(planId)?.plan ?? null),
  );
  useEffect(() => {
    if (planId === null) return setPlan(null);
    const hit = cache.get(planId);
    if (hit && Date.now() - hit.at < FRESH_MS) return setPlan(hit.plan);
    let live = true;
    getInjection<IPlansClient>(PLANS_TYPES.PlansClient)
      .fetchPlan(planId)
      .then((r) => {
        const next = 'plan' in r && r.plan ? planViewOf(r.plan) : null;
        cache.delete(planId);
        if (cache.size >= MAX_PLANS) cache.delete(cache.keys().next().value ?? planId);
        cache.set(planId, { at: Date.now(), plan: next });
        if (live) setPlan(next);
      })
      .catch(() => live && setPlan(null)); // a plan that cannot be read just means "areas only"
    return () => {
      live = false;
    };
  }, [planId]);
  return plan;
}
