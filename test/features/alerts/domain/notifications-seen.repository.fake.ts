import { FakeBase } from '@test/support/fake-base';
import type { INotificationsSeenRepository } from '@/features/alerts/domain/notifications-seen.repository.interface';

export class FakeNotificationsSeenRepository
  extends FakeBase<keyof INotificationsSeenRepository>
  implements INotificationsSeenRepository
{
  constructor(public seen: string[] | null = null) {
    super();
  }

  read(): string[] | null {
    this.record('read', []);
    return this.seen;
  }

  write(ids: readonly string[]): void {
    this.record('write', [ids]);
    this.seen = [...ids];
  }
}
