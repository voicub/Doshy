import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import { DashboardsSqliteRepository } from '@/features/plans/data/dashboards.sqlite.repository';
import { PlansSqliteRepository } from '@/features/plans/data/plans.sqlite.repository';
import { FakeDatabaseService } from '@test/core/services/db/database.service.fake';
import { tempDb } from '@test/core/services/db/test-db.harness';

/** Both SQLite repositories of the plans feature on one migrated throwaway database (it holds the plan 'Home', id 1). Call `cleanup()` when done. */
export function openPlansRepositories() {
  const temp = tempDb();
  const database = new FakeDatabaseService(temp.db);
  return {
    ...temp,
    dashboards: new DashboardsSqliteRepository(database),
    plans: new PlansSqliteRepository(database),
    scope: SHARED_SCOPE,
  };
}
