import { inject, injectable } from 'inversify';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';
import { DB_TYPES } from '@/core/services/db/db.types';
import { one } from '@/core/services/db/sql.utils';
import { setSettings } from '@/lib/db/settings';
import { CURTAIN_AUTOMATION_KEY } from '@/features/appliances/domain/curtain-automation.constants';
import {
  parseCurtainStore,
  trimCurtainStore,
  type CurtainAutoStore,
} from '@/features/appliances/domain/curtain-automation.model';
import type { ICurtainAutomationRepository } from '@/features/appliances/domain/curtain-automation.repository.interface';

@injectable()
export class CurtainAutomationSqliteRepository implements ICurtainAutomationRepository {
  constructor(@inject(DB_TYPES.DatabaseService) private readonly database: IDatabaseService) {}

  load(scope: DbScope): CurtainAutoStore {
    try {
      const row = one(
        this.database.open(scope),
        'SELECT value FROM settings WHERE key = ?',
        CURTAIN_AUTOMATION_KEY,
      );
      return parseCurtainStore(row ? String(row.value) : undefined);
    } catch {
      return parseCurtainStore(undefined);
    }
  }

  save(scope: DbScope, store: CurtainAutoStore, keep: string[]): void {
    setSettings(this.database.open(scope), {
      [CURTAIN_AUTOMATION_KEY]: trimCurtainStore(store, keep),
    });
  }
}
