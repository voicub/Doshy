'use client';
// The write side of the Rack panel and the rack inspector: plan edits that the read-only guest page and a history replay refuse. Kept apart from `use-rack-panel.ts` (live figures,
// header facts) so the inspector and the delete dialog do not carry the stats and readout code with them.
import { onGuestPage } from '@/core/lib/guest-mode.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { useReplay } from '@/features/replay/application/replay.store';
import { isReplaying } from '@/features/replay/domain/replay-gate.utils';
import { addGear } from '@/features/racks/domain/rack-ops.utils';
import type { Mount } from '@/features/racks/domain/rack.model';

/** Edit controls are off on the read-only guest page and while a past moment is replayed. */
export function useRackEditable(): boolean {
  const replaying = useReplay((s) => s.replaying);
  return !replaying && !onGuestPage();
}

/**
 * Apply a pure rack edit (`rack-ops.utils.ts`) as ONE undo step. False when the edit refuses (it answers null) or the page is read-only; an edit that returns the same plan
 * (nothing to change) is a quiet success.
 */
export function rackEdit(fn: (plan: Plan) => Plan | null): boolean {
  if (isReplaying() || onGuestPage()) return false;
  const s = useStore.getState();
  const next = fn(s.plan);
  if (!next) return false;
  if (next !== s.plan) s.editPlan(() => next);
  return true;
}

/** Change fields of one item as ONE undo step (the store runs them through `commitPlan`, so `cleanGear` and `cleanEntities` check them). False on the read-only guest page and during a replay. */
export function rackPatch(id: string, p: Partial<Item>): boolean {
  if (isReplaying() || onGuestPage()) return false;
  useStore.getState().patch('item', id, p);
  return true;
}

/** Put a new piece of equipment into a rack as ONE undo step. Its id, or null when it does not fit or the page is read-only. */
export function rackAdd(
  rackId: string,
  kind: string,
  at: Pick<Mount, 'u' | 'slot' | 'face'>,
): string | null {
  if (isReplaying() || onGuestPage()) return null;
  const s = useStore.getState();
  const done = addGear(s.plan, rackId, kind, at);
  if (!done) return null;
  s.editPlan(() => done.plan);
  return done.id;
}
