import { FakeBase } from '@test/support/fake-base';
import type { Notification } from '@/features/alerts/domain/notification.model';
import type {
  INotificationsUseCase,
  NotificationsAnswer,
} from '@/features/alerts/domain/notifications.usecase.interface';

export class FakeNotificationsUseCase
  extends FakeBase<keyof INotificationsUseCase>
  implements INotificationsUseCase
{
  constructor(
    public notifications: Notification[] = [],
    public staleAt?: number,
  ) {
    super();
  }

  async list(req: Request, opts?: { fresh?: boolean }): Promise<NotificationsAnswer> {
    await this.enter('list', [req.url, opts]);
    return this.staleAt === undefined
      ? { notifications: this.notifications }
      : { notifications: this.notifications, staleAt: this.staleAt };
  }
}
