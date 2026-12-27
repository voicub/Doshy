import type { Notification } from '@/features/alerts/domain/notification.model';

/** `staleAt` (epoch ms of the last good read) is only there while Home Assistant did not answer and the list is the last one it gave. */
export type NotificationsAnswer = { notifications: Notification[]; staleAt?: number };

export interface INotificationsUseCase {
  /**
   * The notifications of the home the request is about. Cached 10 s per home; `fresh` skips that (right after a dismiss) but still shares a read that is running and still respects the circuit breaker.
   * When Home Assistant cannot be asked the last good list is served for up to 30 minutes (with `staleAt`); with none, or an older one, it rejects.
   */
  list(req: Request, opts?: { fresh?: boolean }): Promise<NotificationsAnswer>;
}
