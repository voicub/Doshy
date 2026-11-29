import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { Notification } from '@/features/alerts/domain/notification.model';

/** The server's way to the persistent notifications of one Home Assistant (they live only on its WebSocket API). */
export interface INotificationsGateway {
  /** Checks the home is allowed, asks HA over the WebSocket API and shapes the answer. Rejects on auth failure, error, close or timeout. */
  read(home: HaHome): Promise<Notification[]>;
}
