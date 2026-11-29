import type { DatabaseSync } from 'node:sqlite';
import { injectable } from 'inversify';
import type { IDatabaseTask } from '@/core/services/db/database.service.interface';
import { run } from '@/core/services/db/sql.utils';
import { MOBILE_UNDO_WINDOW_MS } from '@/features/mobile/domain/mobile-dashboards.constants';

/** Really remove dashboards deleted more than a week ago. Returns how many went. Free of the container so the daily task can run it on the connection it is handed. */
export function purgeMobile(db: DatabaseSync, now = Date.now()): number {
  return Number(
    run(
      db,
      'DELETE FROM mobile_dashboards WHERE deleted_at IS NOT NULL AND deleted_at < ?',
      now - MOBILE_UNDO_WINDOW_MS,
    ).changes,
  );
}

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
