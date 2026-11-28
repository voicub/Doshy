import { FakeBase } from '@test/support/fake-base';
import { MAX_RECENT, pushRecent } from '@/features/devices/domain/entity-suggest.utils';
import type { IRecentEntitiesRepository } from '@/features/devices/domain/recent-entities.repository.interface';

export class FakeRecentEntitiesRepository extends FakeBase<keyof IRecentEntitiesRepository> implements IRecentEntitiesRepository {
  constructor(private list: string[] = []) {
    super();
  }

  load(): string[] {
    this.record('load', []);
    return this.list.slice(0, MAX_RECENT);
  }

  remember(id: string): void {
    this.record('remember', [id]);
    this.list = pushRecent(this.list, id);
  }
}
