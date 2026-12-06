'use client';
import { ArrowSquareOutIcon, CheckIcon, ClockIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import type { Alert } from '@/features/alerts/domain/alerts.utils';
import { useAlerts } from '@/features/alerts/application/alerts.store';
import { DEVICE_EVENT } from '@/features/devices/domain/service-actions.utils';
import { useStore } from '@/features/plans/application/plans.store';
import UtilityAlertStep from '@/features/utilities/presentation/utility-alert-step';

/** The room (if the live view is showing) and the device card of the thing that is wrong: what Details does. */
function openDetails(a: Alert) {
  const s = useStore.getState();
  if (a.roomId && s.view === 'live') s.setIsolatedRoom(a.roomId);
  window.dispatchEvent(new CustomEvent(DEVICE_EVENT, { detail: { entity: a.entity } }));
}

/** One notice per alert that still needs an answer, in the queue's own order (most serious first, newest first among equals). Critical ones stay until answered or cleared. */
export function noticeOfAlert(a: Alert, index: number): TrayNotice {
  return {
    id: `alert:${a.id}`,
    severity: a.severity,
    title: `${a.title}${a.roomName ? ` \u00b7 ${a.roomName}` : ''}`,
    text: a.message,
    weight: index,
    at: a.since,
    actions: [
      {
        label: 'Acknowledge',
        icon: CheckIcon,
        onClick: () => useAlerts.getState().acknowledge([a.id]),
      },
      { label: 'Snooze', icon: ClockIcon, onClick: () => useAlerts.getState().snooze([a.id]) },
      { label: 'Details', icon: ArrowSquareOutIcon, onClick: () => openDetails(a) },
    ],
    body: <UtilityAlertStep alert={a} />,
  };
}

/** The alerts as tray notices (the engine that keeps them current is `AlertEngine`). */
export function useAlertNotices(): TrayNotice[] {
  const queue = useAlerts((s) => s.queue);
  return useMemo(() => queue.map(noticeOfAlert), [queue]);
}
