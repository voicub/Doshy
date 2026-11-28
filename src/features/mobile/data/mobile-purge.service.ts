import type { DatabaseSync } from 'node:sqlite';
import { injectable } from 'inversify';
import type { IDatabaseTask } from '@/core/services/db/database.service.interface';
import { purgeMobile } from '@/features/mobile/data/mobile-dashboards.sqlite.repository';

/**
 * The daily purge of mobile dashboards deleted more than a week ago (after the backup, which still holds them). It works on the connection the
 * database service hands it: asking the repository for one would make the service and this task wait for each other when the container builds them.
 */
@injectable()
export class MobilePurgeTask implements IDatabaseTask {
  readonly name = 'mobile';

  run(db: DatabaseSync): void {
    purgeMobile(db);
  }
}
