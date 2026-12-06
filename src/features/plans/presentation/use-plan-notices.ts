'use client';
import { ArrowClockwiseIcon, ArrowCounterClockwiseIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import {
  clearError,
  dismissNotice,
  undoDeletePlan,
  useActivePlan,
} from '@/features/plans/application/active-plan.store';
import { problemText, usePlanUi } from '@/features/plans/application/plan-ui.store';

/** The words for a one-time notice. The plan now on screen is named, so "Showing Home." says which plan the screen went to. */
const NOTICE = {
  'plan-removed': (shown: string) => `This plan was deleted on another device. Showing ${shown}.`,
  'plan-missing': (shown: string) =>
    `The plan this device was set to open no longer exists. Showing ${shown}.`,
} as const;

/**
 * Everything the plan feature says over the screen: that the plan on screen was deleted elsewhere, the Undo after a delete (10 s, the plan store drives it), a short
 * confirmation ("Link copied"), and a failed action (when no plan list is open to show it). The last three answer something the person just did.
 */
export function usePlanNotices(): TrayNotice[] {
  const notice = useActivePlan((s) => s.notice);
  const shown = useActivePlan((s) => s.list?.find((d) => d.id === s.id)?.name ?? 'your home plan');
  const undo = useActivePlan((s) => s.undo);
  const error = useActivePlan((s) => s.error);
  const message = usePlanUi((s) => s.message);
  const lists = usePlanUi((s) => s.lists);
  const retry = usePlanUi((s) => s.retry);
  return useMemo(() => {
    const out: TrayNotice[] = [];
    if (notice)
      out.push({
        id: `plan:${notice}`,
        severity: 'info',
        title: NOTICE[notice](shown),
        onDismiss: dismissNotice,
      });
    if (error !== null && lists === 0)
      out.push({
        id: 'plan:error',
        severity: 'warning',
        reply: true,
        title: problemText(error),
        actions: retry
          ? [
              {
                label: 'Try again',
                icon: ArrowClockwiseIcon,
                onClick: () => {
                  clearError();
                  retry();
                },
              },
            ]
          : undefined,
        onDismiss: clearError,
      });
    if (undo)
      out.push({
        id: `plan:undo:${undo.id}`,
        severity: 'info',
        reply: true,
        title: `Plan "${undo.name}" deleted.`,
        actions: [
          {
            label: 'Undo',
            icon: ArrowCounterClockwiseIcon,
            onClick: () => void undoDeletePlan().catch(() => undefined),
          },
        ],
      });
    if (message)
      out.push({ id: `plan:say:${message}`, severity: 'success', reply: true, title: message });
    return out;
  }, [notice, shown, undo, error, lists, retry, message]);
}
