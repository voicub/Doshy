import type { DatabaseSync } from 'node:sqlite';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';

/** An `IDatabaseService` that hands out one open database (from `tempDb()`) for every scope: what a use case or repository on SQLite needs from it. */
export class FakeDatabaseService implements IDatabaseService {
  constructor(private readonly db: DatabaseSync) {}

  scopeOf(): DbScope {
    return SHARED_SCOPE;
  }

  open(): DatabaseSync {
    return this.db;
  }

  replace(): void {
    throw new Error('not used by this fake');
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
