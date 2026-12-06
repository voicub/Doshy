'use client';
import { ArrowClockwiseIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import { useOfflineWorker } from '@/features/offline/application/offline-worker.store';

/** "A new version is ready: Reload". Shown while an updated offline worker is waiting; Reload makes it take over and reloads the page once. Closing keeps the old version until the app is closed. */
export function useUpdateNotice(): TrayNotice | null {
  const waiting = useOfflineWorker((s) => s.waiting);
  const { applyUpdate, dismissUpdate } = useOfflineWorker((s) => s.actions);
  return useMemo<TrayNotice | null>(
    () =>
      waiting
        ? {
            id: 'update:ready',
            severity: 'info',
            title: 'A new version is ready.',
            actions: [{ label: 'Reload', icon: ArrowClockwiseIcon, onClick: applyUpdate }],
            onDismiss: dismissUpdate,
            weight: 60,
          }
        : null,
    [waiting, applyUpdate, dismissUpdate],
  );
}
