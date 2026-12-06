'use client';
import { useMemo } from 'react';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import { useInbox } from '@/features/alerts/application/inbox.store';
import { DEVICE_EVENT } from '@/features/devices/domain/service-actions.utils';
import { openMaintenance } from '@/features/maintenance/application/maintenance-ui.store';

const TOAST_MS = 8_000;
const TEXT_MAX = 120;

/** A new notification of Home Assistant (or of the dashboard: a finished wash, a maintenance task) for 8 seconds, one at a time, unless the inbox panel is open (the store then shows no toast). */
export function useInboxNotice(): TrayNotice | null {
  const toast = useInbox((s) => s.toast);
  return useMemo(() => {
    if (!toast) return null;
    const clear = () => useInbox.getState().clearToast();
    const open = () => {
      if (toast.id.startsWith('maintenance:')) {
        openMaintenance();
        clear();
        return;
      }
      if (!toast.entity) return useInbox.getState().openTab('notifications');
      window.dispatchEvent(new CustomEvent(DEVICE_EVENT, { detail: { entity: toast.entity } })); // an appliance notice opens the appliance card
      clear();
    };
    return {
      id: `inbox:${toast.id}`,
      severity: 'info',
      title: toast.title,
      text: toast.message.replace(/[\r\n]+/g, ' ').slice(0, TEXT_MAX),
      actions: [
        {
          label: toast.entity || toast.id.startsWith('maintenance:') ? 'Open' : 'Inbox',
          onClick: open,
        },
      ],
      onDismiss: clear,
      dismissLabel: 'Hide notification',
      ttl: TOAST_MS,
    } satisfies TrayNotice;
  }, [toast]);
}
