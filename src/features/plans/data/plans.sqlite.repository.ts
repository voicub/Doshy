import { inject, injectable } from 'inversify';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';
import { DB_TYPES } from '@/core/services/db/db.types';
import {
  getPlan,
  getPlanRev,
  getVersion,
  listVersions,
  putPlan,
  restoreVersion,
  saveVersion,
  saveVersionOf,
} from './plans.datasource';
import type { PlanInput } from '@/features/plans/domain/dashboard-input.utils';
import type { Version } from '@/features/plans/domain/plan-version.model';
import type {
  IPlansRepository,
  PlanPutResult,
  PlanSave,
  WorkingPlan,
} from '@/features/plans/domain/plans.repository.interface';

/** Working plans and versions on the database of the scope: the SQL lives in plans.datasource.ts, which legacy callers still use on a connection. */
@injectable()
export class PlansSqliteRepository implements IPlansRepository {
  constructor(@inject(DB_TYPES.DatabaseService) private readonly database: IDatabaseService) {}

  getPlan(scope: DbScope, dashboardId: number): WorkingPlan | null {
    return getPlan(this.database.open(scope), dashboardId);
  }

  getPlanRev(scope: DbScope, dashboardId: number): number | null {
    return getPlanRev(this.database.open(scope), dashboardId);
  }

  putPlan(scope: DbScope, dashboardId: number, input: PlanSave, now = Date.now()): PlanPutResult {
    return putPlan(this.database.open(scope), dashboardId, input, now);
  }

  listVersions(scope: DbScope, dashboardId: number): Version[] {
    return listVersions(this.database.open(scope), dashboardId);
  }

  getVersion(scope: DbScope, dashboardId: number, id: number): { format: number; json: string } {
    return getVersion(this.database.open(scope), dashboardId, id);
  }

  saveVersion(scope: DbScope, dashboardId: number, label: unknown, now = Date.now()): Version {
    return saveVersion(this.database.open(scope), dashboardId, label, now);
  }

  saveVersionOf(
    scope: DbScope,
    dashboardId: number,
    plan: PlanInput,
    label: unknown,
    now = Date.now(),
  ): Version {
    return saveVersionOf(this.database.open(scope), dashboardId, plan, label, now);
  }

  restoreVersion(scope: DbScope, dashboardId: number, id: number, now = Date.now()): WorkingPlan {
    return restoreVersion(this.database.open(scope), dashboardId, id, now);
  }
}
