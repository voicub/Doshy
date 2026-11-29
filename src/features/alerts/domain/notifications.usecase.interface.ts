import type { Notification } from '@/features/alerts/domain/notification.model';

export interface INotificationsUseCase {
  /** The notifications of the home the request is about. Cached 10 s per home; `fresh` skips the cache (right after a dismiss). */
  list(req: Request, opts?: { fresh?: boolean }): Promise<Notification[]>;
}
