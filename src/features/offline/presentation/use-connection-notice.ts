'use client';
import { ArrowClockwiseIcon } from '@phosphor-icons/react';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import { plainError } from '@/core/utils/plain-error.utils';
import { anyState } from '@/features/devices/domain/states-merge.utils';
import { useHomeLabel } from '@/features/homes/application/homes.store';
import {
  currentStaleAt,
  currentStaleSlow,
  offlineNote,
  subscribeStale,
} from '@/features/offline/domain/offline-status.utils';
import { usePoll, useStore } from '@/features/plans/application/plans.store';

const TICK_MS = 30_000;

const onlineEvents = (notify: () => void) => {
  addEventListener('online', notify);
  addEventListener('offline', notify);
  return () => {
    removeEventListener('online', notify);
    removeEventListener('offline', notify);
  };
};

/**
 * The one notice about the connection, whichever way it broke: Home Assistant did not answer (critical, with Try again; the last known state stays on screen), or the browser is
 * offline / the worker answered with a stored copy ("12 min ago", a warning). Both share the key `connection`, so they are never shown twice.
 */
export function useConnectionNotice(): TrayNotice | null {
  const haError = useStore((s) => s.haError);
  const hasStates = useStore(anyState);
  const homeLabel = useHomeLabel(); // with several homes the title says which one is offline: the others are unaffected
  const online = useSyncExternalStore(
    onlineEvents,
    () => navigator.onLine,
    () => true,
  );
  const staleAt = useSyncExternalStore(subscribeStale, currentStaleAt, () => null);
  const slow = useSyncExternalStore(subscribeStale, currentStaleSlow, () => false);
  const lastLiveAt = usePoll((s) => s.at);
  const [now, setNow] = useState(Date.now);
  const note = haError
    ? null
    : offlineNote({ online, haError: null, staleAt, slow, lastLiveAt }, now);
  const shown = note !== null;

  useEffect(() => {
    if (!shown) return undefined;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), TICK_MS); // only while the note is up: "12 min ago" moves on
    return () => clearInterval(t);
  }, [shown]);

  return useMemo<TrayNotice | null>(() => {
    if (haError)
      return {
        id: 'connection:ha',
        key: 'connection',
        severity: 'critical',
        title: homeLabel ? `${homeLabel} is offline` : 'Home Assistant unreachable',
        text: `${plainError(haError)}${hasStates ? ' Showing the last known state.' : ''}`,
        actions: [
          {
            label: 'Try again',
            icon: ArrowClockwiseIcon,
            onClick: () => void useStore.getState().refreshStates(),
          },
        ],
      };
    if (note === null) return null;
    return { id: 'connection:stale', key: 'connection', severity: 'warning', title: note };
  }, [haError, hasStates, homeLabel, note]);
}
