import { inject, injectable } from 'inversify';
import type { DbScope } from '@/core/services/db/database.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import type { Dashboard, DashboardList } from '@/features/plans/domain/dashboard.model';
import {
  parseCreateBody,
  parseIdBody,
  parseOrderBody,
  parsePatchBody,
} from '@/features/plans/domain/dashboard-input.utils';
import type { IDashboardsRepository } from '@/features/plans/domain/dashboards.repository.interface';
import {
  parsePlanBody,
  parseRestoreBody,
  parseVersionBody,
} from '@/features/plans/domain/plan-input.utils';
import type { Version } from '@/features/plans/domain/plan-version.model';
import type {
  IPlansRepository,
  PlanPutResult,
  WorkingPlan,
} from '@/features/plans/domain/plans.repository.interface';
import type { IPlansUseCase, PlanRead } from '@/features/plans/domain/plans.usecase.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';

/** Checks what a request carries, then asks the repositories: the routes of /api/db/dashboards only read the request and shape the reply. */
@injectable()
export class PlansUseCase implements IPlansUseCase {
  constructor(
    @inject(PLANS_TYPES.DashboardsRepository) private readonly dashboards: IDashboardsRepository,
    @inject(PLANS_TYPES.PlansRepository) private readonly plans: IPlansRepository,
  ) {}

  list(scope: DbScope): DashboardList {
    return this.dashboards.list(scope);
  }

  create(scope: DbScope, body: unknown): Dashboard {
    return this.dashboards.create(scope, parseCreateBody(body));
  }

  patch(scope: DbScope, id: number, body: unknown): Dashboard {
    return this.dashboards.patch(scope, id, parsePatchBody(body));
  }

  remove(scope: DbScope, id: number): void {
    this.dashboards.softDelete(scope, id);
  }

  undelete(scope: DbScope, id: number): Dashboard {
    return this.dashboards.undelete(scope, id);
  }

  setDefault(scope: DbScope, body: unknown): void {
    this.dashboards.setDefault(scope, parseIdBody(body));
  }

  reorder(scope: DbScope, body: unknown): void {
    this.dashboards.setOrder(scope, parseOrderBody(body));
  }

  readPlan(scope: DbScope, id: number, since: string | null): PlanRead {
    this.dashboards.require(scope, id);
    const rev = since === null ? null : this.plans.getPlanRev(scope, id);
    if (rev !== null && Number(since) === rev) return { kind: 'unchanged', rev }; // a poll costs one tiny read, not the plan
    const plan = this.plans.getPlan(scope, id);
    return plan ? { kind: 'plan', plan } : { kind: 'empty' };
  }

  savePlan(scope: DbScope, id: number, body: unknown): PlanPutResult {
    return this.plans.putPlan(scope, id, parsePlanBody(body));
  }

  versions(scope: DbScope, id: number): Version[] {
    this.dashboards.require(scope, id);
    return this.plans.listVersions(scope, id);
  }

  saveVersion(scope: DbScope, id: number, body: unknown): Version {
    const { label, plan } = parseVersionBody(body);
    return plan
      ? this.plans.saveVersionOf(scope, id, plan, label)
      : this.plans.saveVersion(scope, id, label);
  }

  restore(scope: DbScope, id: number, body: unknown): WorkingPlan {
    return this.plans.restoreVersion(scope, id, parseRestoreBody(body));
  }

  thumb(scope: DbScope, id: number): { data: Buffer; rev: number } {
    const thumb = this.dashboards.getThumb(scope, id);
    if (!thumb) throw new HttpError(404, 'not_found', 'This plan has no thumbnail yet.');
    return thumb;
  }

  setThumb(scope: DbScope, id: number, data: Buffer): number {
    return this.dashboards.setThumb(scope, id, data);
  }
}
