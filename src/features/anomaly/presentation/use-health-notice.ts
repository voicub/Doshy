'use client';
import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import { useAnomaly } from '@/features/anomaly/application/anomaly.store';
import { useHealthUi } from '@/features/anomaly/application/health-ui.store';
import { visible } from '@/features/anomaly/domain/anomaly-prefs.utils';

/** Home health as a quiet notice, only while something looks unusual ("All normal" needs no words). It waits behind the count chip; the count is in its id, so a closed one returns when the number changes. */
export function useHealthNotice(): TrayNotice | null {
  const raw = useAnomaly((s) => s.raw);
  const prefs = useAnomaly((s) => s.prefs);
  const count = useMemo(() => visible(prefs, raw, Date.now()).length, [prefs, raw]);
  return useMemo<TrayNotice | null>(
    () =>
      count === 0
        ? null
        : {
            id: `health:${count}`,
            severity: 'info',
            quiet: true,
            title: `Home health: ${count} unusual`,
            text: 'Something in the house behaves differently than usual.',
            actions: [
              {
                label: 'Details',
                icon: ArrowSquareOutIcon,
                onClick: () => useHealthUi.getState().show(),
              },
            ],
          },
    [count],
  );
}
