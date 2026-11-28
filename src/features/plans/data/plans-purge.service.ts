import type { DatabaseSync } from 'node:sqlite';
import { injectable } from 'inversify';
import type { IDatabaseTask } from '@/core/services/db/database.service.interface';
import { purgeDashboards } from '@/features/plans/data/dashboards.datasource';

/**
 * The daily purge of plans deleted more than a week ago (after the backup, which still holds them). It works on the connection the database service hands
 * it: asking the repository for one would make the service and this task wait for each other when the container builds them.
 */
@injectable()
export class PlansPurgeTask implements IDatabaseTask {
  readonly name = 'dashboards';

  run(db: DatabaseSync): void {
    purgeDashboards(db);
  }
}
