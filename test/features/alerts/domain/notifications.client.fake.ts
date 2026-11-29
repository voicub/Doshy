import { FakeBase } from '@test/support/fake-base';
import type { INotificationsClient } from '@/features/alerts/domain/notifications.http.repository.interface';
import type { Notification } from '@/features/alerts/domain/notification.model';

/** What the app's own notifications route answers: a list, or null when Home Assistant cannot be asked. */
export class FakeNotificationsClient
  extends FakeBase<keyof INotificationsClient>
  implements INotificationsClient
{
  constructor(public answer: Notification[] | null = []) {
    super();
  }

  async list(fresh: boolean): Promise<Notification[] | null> {
    await this.enter('list', [fresh]);
    return this.answer;
  }
}
