import { inject, injectable } from 'inversify';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';
import { DB_TYPES } from '@/core/services/db/db.types';
import {
  createDashboard,
  defaultDashboardId,
  getDashboard,
  getThumb,
  listDashboards,
  patchDashboard,
  purgeDashboards,
  requireDashboard,
  setDashboardOrder,
  setDefaultDashboard,
  setThumb,
  softDeleteDashboard,
  undeleteDashboard,
} from '@/features/plans/data/dashboards.datasource';
import type { Dashboard, DashboardList } from '@/features/plans/domain/dashboard.model';
import type {
  DashboardIdentity,
  NewDashboard,
} from '@/features/plans/domain/dashboard-input.utils';
import type { IDashboardsRepository } from '@/features/plans/domain/dashboards.repository.interface';

/** Dashboards on the database of the scope: the SQL lives in dashboards.datasource.ts, which legacy callers still use on a connection. */
@injectable()
export class DashboardsSqliteRepository implements IDashboardsRepository {
  constructor(@inject(DB_TYPES.DatabaseService) private readonly database: IDatabaseService) {}

  list(scope: DbScope): DashboardList {
    return listDashboards(this.database.open(scope));
  }

  get(scope: DbScope, id: number): Dashboard {
    return getDashboard(this.database.open(scope), id);
  }

  require(scope: DbScope, id: number): void {
    requireDashboard(this.database.open(scope), id);
  }

  defaultId(scope: DbScope): number {
    return defaultDashboardId(this.database.open(scope));
  }

  create(scope: DbScope, input: NewDashboard, now = Date.now()): Dashboard {
    return createDashboard(this.database.open(scope), input, now);
  }

  patch(scope: DbScope, id: number, patch: DashboardIdentity, now = Date.now()): Dashboard {
    return patchDashboard(this.database.open(scope), id, patch, now);
  }

  softDelete(scope: DbScope, id: number, now = Date.now()): void {
    softDeleteDashboard(this.database.open(scope), id, now);
  }

  undelete(scope: DbScope, id: number, now = Date.now()): Dashboard {
    return undeleteDashboard(this.database.open(scope), id, now);
  }

  purgeExpired(scope: DbScope, now = Date.now()): number {
    return purgeDashboards(this.database.open(scope), now);
  }

  setDefault(scope: DbScope, id: number): void {
    setDefaultDashboard(this.database.open(scope), id);
  }

  setOrder(scope: DbScope, ids: number[]): void {
    setDashboardOrder(this.database.open(scope), ids);
  }

  setThumb(scope: DbScope, id: number, data: Buffer): number {
    return setThumb(this.database.open(scope), id, data);
  }

  getThumb(scope: DbScope, id: number): { data: Buffer; rev: number } | null {
    return getThumb(this.database.open(scope), id);
  }
}
