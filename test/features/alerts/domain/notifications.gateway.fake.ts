import { FakeBase } from '@test/support/fake-base';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { Notification } from '@/features/alerts/domain/notification.model';
import type { INotificationsGateway } from '@/features/alerts/domain/notifications.gateway.interface';

export class FakeNotificationsGateway
  extends FakeBase<keyof INotificationsGateway>
  implements INotificationsGateway
{
  constructor(public notifications: Notification[] = []) {
    super();
  }

  async read(home: HaHome): Promise<Notification[]> {
    await this.enter('read', [home]);
    return this.notifications;
  }
}
