import { inject, injectable } from 'inversify';
import { allowHome } from '@/core/services/home-assistant/ha-server.utils';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import { wsCommand, type SocketFactory } from '@/core/services/home-assistant/ha-ws-command.utils';
import { ALERTS_TYPES } from '@/features/alerts/domain/alerts.types';
import type { Notification } from '@/features/alerts/domain/notification.model';
import { shapeNotifications } from '@/features/alerts/domain/notification.model';
import type { INotificationsGateway } from '@/features/alerts/domain/notifications.gateway.interface';

// Home Assistant is given 12 s: a busy core still answers, and the browser itself gives up at 15 s.
const COMMAND_TIMEOUT_MS = 12_000;

@injectable()
export class NotificationsGateway implements INotificationsGateway {
  constructor(@inject(ALERTS_TYPES.SocketFactory) private readonly sockets: SocketFactory) {}

  async read(home: HaHome): Promise<Notification[]> {
    await allowHome(home);
    return shapeNotifications(
      await wsCommand(
        home.baseUrl,
        home.token,
        this.sockets,
        { type: 'persistent_notification/get' },
        'Home Assistant could not list notifications',
        COMMAND_TIMEOUT_MS,
      ),
    );
  }
}
