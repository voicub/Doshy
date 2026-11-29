import type { DatabaseSync } from 'node:sqlite';
import { injectable } from 'inversify';
import type { IDbInfoContributor } from '@/core/services/db/info.service.interface';
import { all, one } from '@/core/services/db/sql.utils';
import type { PlansDbInfo } from '@/features/plans/domain/plans-db-info.model';
import { KEEP_VERSIONS, SNAPSHOT_EVERY_MS } from '@/features/plans/domain/plans.constants';
import { defaultDashboardId, listDashboards } from './dashboards.datasource';

@injectable()
export class PlansDbInfoAdapter implements IDbInfoContributor {
  contribute(db: DatabaseSync): { info: PlansDbInfo; changedAt: number | null } {
    const home = one(
      db,
      'SELECT version, updated_at, bytes FROM plans WHERE dashboard_id = ? AND active = 1',
      defaultDashboardId(db),
    );
    const versionsOf = new Map(
      all(
        db,
        'SELECT dashboard_id, COUNT(*) AS n FROM plans WHERE active = 0 GROUP BY dashboard_id',
      ).map((r) => [Number(r.dashboard_id), Number(r.n)]),
    );
    const dashboards = listDashboards(db).dashboards;
    return {
      info: {
        plan: home
          ? { rev: Number(home.version), updatedAt: Number(home.updated_at), bytes: Number(home.bytes) }
          : null,
        versions: dashboards.reduce((n, d) => n + (versionsOf.get(d.id) ?? 0), 0),
        keepVersions: KEEP_VERSIONS,
        snapshotEveryMs: SNAPSHOT_EVERY_MS,
        dashboards: dashboards.map((d) => ({
          id: d.id,
          name: d.name,
          bytes: d.bytes,
          versions: versionsOf.get(d.id) ?? 0,
        })),
      },
      changedAt: Math.max(0, ...dashboards.map((d) => d.updatedAt)) || null,
    };
  }
}
