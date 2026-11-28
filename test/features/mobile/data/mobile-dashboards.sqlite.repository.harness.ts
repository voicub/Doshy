import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import { MobileDashboardsSqliteRepository } from '@/features/mobile/data/mobile-dashboards.sqlite.repository';
import { DashboardsSqliteRepository } from '@/features/plans/data/dashboards.sqlite.repository';
import { FakeDatabaseService } from '@test/core/services/db/database.service.fake';
import { tempDb } from '@test/core/services/db/test-db.harness';

/** The SQLite repository on a migrated throwaway database, with the real plans repository behind it. Call `cleanup()` when done. */
export function openMobileRepository() {
  const temp = tempDb();
  const database = new FakeDatabaseService(temp.db);
  const repo = new MobileDashboardsSqliteRepository(database, new DashboardsSqliteRepository(database));
  return { ...temp, repo, scope: SHARED_SCOPE };
}
