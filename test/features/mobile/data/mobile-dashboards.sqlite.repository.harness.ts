import type { DatabaseSync } from 'node:sqlite';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';
import { MobileDashboardsSqliteRepository } from '@/features/mobile/data/mobile-dashboards.sqlite.repository';
import { tempDb } from '@test/core/services/db/test-db.harness';

/** An `IDatabaseService` that hands out one open database for every scope (the repository only ever calls `open`). */
export class FixedDatabaseService implements IDatabaseService {
  constructor(private readonly db: DatabaseSync) {}

  scopeOf(): DbScope {
    return SHARED_SCOPE;
  }

  open(): DatabaseSync {
    return this.db;
  }

  replace(): void {
    throw new Error('not used by the mobile repository');
  }

  close(): void {
    this.db.close();
  }

  file(): string {
    return '';
  }

  backupDir(): string {
    return '';
  }

  bytes(): number {
    return 0;
  }
}

/** The SQLite repository on a migrated throwaway database. Call `cleanup()` when done. */
export function openMobileRepository() {
  const temp = tempDb();
  const repo = new MobileDashboardsSqliteRepository(new FixedDatabaseService(temp.db));
  return { ...temp, repo, scope: SHARED_SCOPE };
}
