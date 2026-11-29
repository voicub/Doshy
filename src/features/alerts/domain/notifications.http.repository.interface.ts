import type { Notification } from '@/features/alerts/domain/notification.model';

/** The browser's way to the notifications of the home on screen (the app's own /api/ha/notifications route). */
export interface INotificationsClient {
  /** The list, or null when the route answered that Home Assistant cannot be asked. Rejects when the route cannot be reached. */
  list(fresh: boolean): Promise<Notification[] | null>;
}
