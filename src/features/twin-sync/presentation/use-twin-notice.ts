'use client';
import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import { useTwin } from '@/features/twin-sync/application/twin.store';
import { useTwinUi } from '@/features/twin-sync/application/twin-ui.store';

/** The twin is healthy from this score up: below it the plan and Home Assistant have drifted apart and a quiet notice says so. */
export const TWIN_GOOD = 90;

/** Twin health as a quiet notice, only below a good score. It waits behind the count chip; the score is in its id, so a closed one returns when the score changes. */
export function useTwinNotice(): TrayNotice | null {
  const score = useTwin((s) => s.report?.health.score ?? null);
  const headline = useTwin((s) => s.report?.health.headline ?? '');
  return useMemo<TrayNotice | null>(
    () =>
      score === null || score >= TWIN_GOOD
        ? null
        : {
            id: `twin:${score}`,
            severity: 'info',
            quiet: true,
            title: `Twin health ${score} of 100`,
            text: headline || undefined,
            actions: [
              {
                label: 'Open',
                icon: ArrowSquareOutIcon,
                onClick: () => useTwinUi.getState().show(),
              },
            ],
          },
    [score, headline],
  );
}
