import type { DbScope } from '@/core/services/db/database.service.interface';
import {
  trimCurtainStore,
  type CurtainAutoStore,
} from '@/features/appliances/domain/curtain-automation.model';
import type { ICurtainAutomationRepository } from '@/features/appliances/domain/curtain-automation.repository.interface';
import { FakeBase } from '@test/support/fake-base';

/** In-memory memory of the dawn rule: one row for every scope, trimmed like the SQLite one (only the curtains asked to keep, short texts). */
export class FakeCurtainAutomationRepository
  extends FakeBase<keyof ICurtainAutomationRepository>
  implements ICurtainAutomationRepository
{
  private store: CurtainAutoStore;

  constructor(seed: CurtainAutoStore = { items: {} }) {
    super();
    this.store = seed;
  }

  load(scope: DbScope): CurtainAutoStore {
    this.record('load', [scope]);
    return this.store;
  }

  save(scope: DbScope, store: CurtainAutoStore, keep: string[]): void {
    this.record('save', [scope, store, keep]);
    this.store = trimCurtainStore(store, keep);
  }
}
