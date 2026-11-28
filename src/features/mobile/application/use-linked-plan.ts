'use client';
import { useEffect, useState } from 'react';
import { fetchPlan } from '@/lib/dbApi';
import { planViewOf } from '@/features/mobile/domain/mobile-view.utils';
import type { Plan } from '@/lib/types';

// The plan a dashboard is linked to (its rooms and Doshy scenes), read once per page and again after a minute. It is a read of the plan's saved copy on the server, whichever plan this device shows in 3D.
const FRESH_MS = 60_000;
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
    fetchPlan(planId)
      .then((r) => {
        const next = 'plan' in r && r.plan ? planViewOf(r.plan) : null;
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
