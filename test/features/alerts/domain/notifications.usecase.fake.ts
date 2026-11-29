import { FakeBase } from '@test/support/fake-base';
import type { Notification } from '@/features/alerts/domain/notification.model';
import type { INotificationsUseCase } from '@/features/alerts/domain/notifications.usecase.interface';

export class FakeNotificationsUseCase
  extends FakeBase<keyof INotificationsUseCase>
  implements INotificationsUseCase
{
  constructor(public notifications: Notification[] = []) {
    super();
  }

  async list(req: Request, opts?: { fresh?: boolean }): Promise<Notification[]> {
    await this.enter('list', [req.url, opts]);
    return this.notifications;
  }
}
