import type { PlanSnapshot } from '@/features/plans/domain/plan-state.utils';

/** The home the plan on screen shows, from the plan list. Null while the list does not have it (the main home). */
export function homeOfSnapshot(s: Pick<PlanSnapshot, 'id' | 'list'>): string | null {
  return s.list?.find((d) => d.id === s.id)?.haConnection ?? null;
}
