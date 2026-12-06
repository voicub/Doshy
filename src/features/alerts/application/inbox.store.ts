'use client';
import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import '@/features/alerts/domain/alerts.module';
import '@/features/devices/domain/devices.module';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IHaStatesRepository } from '@/features/devices/domain/ha-states.repository.interface';
import { errorMessage } from '@/core/utils/guards.utils';
import { plainError } from '@/core/utils/plain-error.utils';
import { onHomeChange } from '@/core/services/home-assistant/ha-home.utils';
import { ALERTS_TYPES } from '@/features/alerts/domain/alerts.types';
import type { Notification } from '@/features/alerts/domain/notification.model';
import type { INotificationsClient } from '@/features/alerts/domain/notifications.http.repository.interface';
import type { INotificationsSeenRepository } from '@/features/alerts/domain/notifications-seen.repository.interface';
import { diffNotifications } from '@/features/alerts/domain/notifications.utils';

export type InboxTab = 'notifications' | 'updates';

const POLL_TIP = 'Home Assistant could not be asked for notifications.';

type Inbox = {
  open: boolean;
  tab: InboxTab;
  notifications: Notification[];
  loaded: boolean;
  unavailable: boolean;
  seen: string[] | null;
  /** Dashboard-only notices never go through Home Assistant's create/dismiss services. */
  local: Notification[];
  addLocal: (notification: Notification) => void;
  toast:
    | (Notification & {
        /** An appliance card to open on tap instead of the inbox (the "washing machine is done" toast). */ entity?: string;
      })
    | null;
  error: string | null;
  setOpen: (open: boolean) => void;
  openTab: (tab: InboxTab) => void;
  toggle: () => void;
  setTab: (tab: InboxTab) => void;
  clearToast: () => void;
  refresh: (fresh?: boolean) => Promise<void>;
  /** Dismiss in Home Assistant (only ever from a click). Resolves when done; failures land in `error`. */
  dismiss: (ids: string[]) => Promise<void>;
};

let epoch = 0; // counts the homes shown so far: an answer from an older one is dropped
const createInbox = (client: INotificationsClient, seenRepository: INotificationsSeenRepository) =>
  create<Inbox>()((set, get) => {
    const markSeen = () => {
      const seen = get().notifications.map((n) => n.id);
      seenRepository.write(seen);
      set({ seen, toast: null });
    };
    return {
      open: false,
      tab: 'notifications',
      notifications: [],
      loaded: false,
      unavailable: false,
      local: [],
      addLocal: (notification) =>
        set((s) => ({
          local: [notification, ...s.local.filter((n) => n.id !== notification.id)].slice(0, 40),
          notifications: [notification, ...s.notifications.filter((n) => n.id !== notification.id)],
          toast: notification,
        })),
      seen: null,
      toast: null,
      error: null,
      setOpen: (open) => {
        set({ open, error: null });
        if (open && get().tab === 'notifications') markSeen();
      },
      openTab: (tab) => {
        set({ open: true, tab, error: null });
        if (tab === 'notifications') markSeen();
      },
      toggle: () => get().setOpen(!get().open),
      setTab: (tab) => {
        set({ tab, error: null });
        if (tab === 'notifications') markSeen();
      },
      clearToast: () => set({ toast: null }),
      refresh: async (fresh = false) => {
        const mine = epoch;
        try {
          const fetched = await client.list(fresh);
          if (mine !== epoch) return; // another home came on screen meanwhile: this is the old home's answer
          if (!fetched) throw new Error(POLL_TIP);
          const prev = get();
          const list = [...prev.local, ...fetched];
          const arrived = prev.loaded
            ? list.filter((n) => !prev.notifications.some((p) => p.id === n.id))
            : [];
          const watching = prev.open && prev.tab === 'notifications';
          set({
            notifications: list,
            loaded: true,
            unavailable: false,
            seen: prev.seen ?? seenRepository.read(),
            toast: !watching && arrived.length ? arrived[0] : prev.toast,
          });
          if (watching) markSeen();
        } catch {
          set({ unavailable: true });
        }
      },
      dismiss: async (ids) => {
        const localIds = new Set(get().local.map((n) => n.id));
        const remote = ids.filter((id) => !localIds.has(id));
        const results = await Promise.allSettled(
          remote.map((id) =>
            getInjection<IHaStatesRepository>(DEVICES_TYPES.StatesRepository).callService({
              domain: 'persistent_notification',
              service: 'dismiss',
              data: { notification_id: id },
            }),
          ),
        );
        const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
        const gone = new Set([
          ...ids.filter((id) => localIds.has(id)),
          ...remote.filter((_, i) => results[i].status === 'fulfilled'),
        ]);
        set((s) => ({
          local: s.local.filter((n) => !gone.has(n.id)),
          notifications: s.notifications.filter((n) => !gone.has(n.id)),
          error: failed.length
            ? `Could not dismiss ${failed.length === 1 ? 'it' : `${failed.length} of them`}. ${plainError(errorMessage(failed[0].reason), 'Home Assistant did not accept it.')}`
            : null,
        }));
        if (gone.size) {
          markSeen();
          await get().refresh(true);
        }
      },
    };
  });

export const useInbox = createInbox(
  getInjection<INotificationsClient>(ALERTS_TYPES.NotificationsClient),
  getInjection<INotificationsSeenRepository>(ALERTS_TYPES.NotificationsSeenRepository),
);

// Another home on screen: its notifications are not this home's. Nothing is announced for them (`loaded: false` makes the first read a quiet one).
onHomeChange(() => {
  epoch++;
  useInbox.setState({
    notifications: [],
    local: [],
    loaded: false,
    unavailable: false,
    toast: null,
  });
  void useInbox.getState().refresh(true);
});

/** How many notifications the user has not looked at yet. */
export const freshCount = (s: Pick<Inbox, 'seen' | 'notifications'>) =>
  diffNotifications(s.seen, s.notifications).fresh.length;
