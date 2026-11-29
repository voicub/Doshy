import type { DatabaseSync } from 'node:sqlite';
import { injectable, multiInject, optional } from 'inversify';
import { backupDir, dbBytes } from './connection.utils';
import { lastBackupAt } from './backup.utils';
import { DB_TYPES } from './db.types';
import type { DbCoreInfo, IDbInfoContributor, IDbInfoService } from './info.service.interface';
import { userVersion } from './migrations.registry';
import { one } from './sql.utils';

/** Numbers for the Data panel: all small indexed reads; features add theirs through contributors. */
@injectable()
export class DbInfoService implements IDbInfoService {
  constructor(
    @multiInject(DB_TYPES.InfoContributor)
    @optional()
    private readonly contributors: IDbInfoContributor[] = [],
  ) {}

  info(db: DatabaseSync): DbCoreInfo & Record<string, unknown> {
    const settings = one(db, 'SELECT COUNT(*) AS n, MAX(updated_at) AS at FROM settings');
    const extra: Record<string, unknown> = {};
    let lastSavedAt = settings?.at == null ? null : Number(settings.at);
    for (const c of this.contributors) {
      const { info, changedAt } = c.contribute(db);
      Object.assign(extra, info);
      if (changedAt !== null)
        lastSavedAt = lastSavedAt === null ? changedAt : Math.max(lastSavedAt, changedAt);
    }
    return {
      ...extra,
      bytes: dbBytes(),
      schema: userVersion(db),
      settings: Number(settings?.n ?? 0),
      lastBackupAt: lastBackupAt(backupDir()),
      lastSavedAt,
    };
  }
}
