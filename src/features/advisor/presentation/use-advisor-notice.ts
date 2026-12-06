'use client';
import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import { useAdvisor } from '@/features/advisor/application/advisor.store';
import { useAdvisorUi } from '@/features/advisor/application/advisor-ui.store';

/** The best idea of the day as a quiet notice, when the owner turned "Show today's ideas" on and the advisor has one. It waits behind the count chip; the idea is in its id, so a closed one returns tomorrow. */
export function useAdvisorNotice(): TrayNotice | null {
  const todayCard = useAdvisor((s) => s.settings.todayCard);
  const advice = useAdvisor((s) => s.result?.advice);
  const top = advice?.[0];
  const more = (advice?.length ?? 0) - 1;
  return useMemo<TrayNotice | null>(
    () =>
      !todayCard || !top
        ? null
        : {
            id: `advisor:${top.id}`,
            severity: 'info',
            quiet: true,
            title: `Advisor: ${top.title}`,
            text: `${top.detail}${more > 0 ? ` ${more} more idea${more === 1 ? '' : 's'} in the advisor.` : ''}`,
            actions: [
              {
                label: 'Open',
                icon: ArrowSquareOutIcon,
                onClick: () => useAdvisorUi.getState().show(),
              },
            ],
          },
    [todayCard, top, more],
  );
}
