import { injectable } from 'inversify';
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import { REQUEST_TIMEOUT_MS, within } from '@/core/utils/request-timeout.utils';
import type { INotificationsClient } from '@/features/alerts/domain/notifications.http.repository.interface';
import type { Notification } from '@/features/alerts/domain/notification.model';

@injectable()
export class NotificationsHttpRepository implements INotificationsClient {
  async list(fresh: boolean): Promise<Notification[] | null> {
    const res = await haFetch(`/api/ha/notifications${fresh ? '?fresh=1' : ''}`, {
      cache: 'no-store',
      signal: within(REQUEST_TIMEOUT_MS),
    });
    const body: { notifications?: Notification[]; error?: boolean } = await res.json();
    if (!res.ok || body.error || !Array.isArray(body.notifications)) return null;
    return body.notifications;
  }
}
