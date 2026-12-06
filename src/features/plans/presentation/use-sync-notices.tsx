'use client';
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import { getInjection } from '@/core/di/container';
import '@/features/plans/domain/plans.module';
import type { IPlanSync } from '@/features/plans/domain/plan-sync.service.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import { useSync } from '@/core/services/sync-status.store';
import PlanConflictChoice from './plan-conflict-choice';
import { whenText } from './sync-words.utils';

const sync = () => getInjection<IPlanSync>(PLANS_TYPES.PlanSync);

/**
 * What the plan sync has to say that needs a person: two versions of the plan (the choice is the notice's body), a plan this device kept ("Restore it" or "Not now"),
 * changes that wait for the server, and a save that failed. "Saving" and "Saved" are not notices: the status light next to the brand (sync-status.tsx) shows them.
 */
export function useSyncNotices(): TrayNotice[] {
  const phase = useSync((s) => s.phase);
  const message = useSync((s) => s.message);
  const conflict = useSync((s) => s.conflict);
  const stash = useSync((s) => s.stash);
  return useMemo(() => {
    const out: TrayNotice[] = [];
    if (conflict)
      out.push({
        id: 'sync:conflict',
        key: 'plan-sync',
        severity: 'warning',
        title: 'Two versions of your plan',
        body: <PlanConflictChoice />,
        weight: 10,
      });
    if (stash && !conflict)
      out.push({
        id: `sync:stash:${stash.slot}:${stash.at ?? 0}`,
        severity: 'info',
        title: `We kept your previous plan${stash.at ? ` from ${whenText(stash.at)}` : ''} (${stash.items} items, ${stash.walls} walls).`,
        actions: [
          {
            label: 'Restore it',
            icon: ArrowCounterClockwiseIcon,
            onClick: () => sync().restoreStash(stash),
          },
          { label: 'Not now', onClick: () => sync().dismissStash(stash) },
        ],
      });
    if (phase === 'offline' && !conflict)
      out.push({
        id: 'sync:offline',
        key: 'connection', // the same fact as the connection notice ("showing the last known state"): one row, and this one wins because it says what happens to the changes
        weight: 10,
        severity: 'warning',
        title: 'Offline: your changes will sync when the server is back.',
      });
    if (phase === 'error' && !conflict)
      out.push({
        id: 'sync:error',
        key: 'plan-sync',
        severity: 'warning',
        title: 'Your latest changes are not saved.',
        text: message || undefined,
      });
    return out;
  }, [phase, message, conflict, stash]);
}
