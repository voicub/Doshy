import { inject, injectable } from 'inversify';
import type { DbScope } from '@/core/services/db/database.service.interface';
import { parseOrderBody } from '@/features/plans/domain/dashboard-input.utils';
import type { MobileDashboard, MobileSummary } from '@/features/mobile/domain/mobile-dashboard.model';
import {
  parseMobileCreate,
  parseMobilePatch,
  requireConfirm,
} from '@/features/mobile/domain/mobile-dashboard-input.utils';
import type {
  IMobileDashboardsRepository,
  PutResult,
  SiteIndex,
} from '@/features/mobile/domain/mobile-dashboards.repository.interface';
import type { IMobileDashboardsUseCase } from '@/features/mobile/domain/mobile-dashboards.usecase.interface';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';

/** Checks what a request carries, then asks the repository: the routes of /api/db/mobile only read the request and shape the reply. */
@injectable()
export class MobileDashboardsUseCase implements IMobileDashboardsUseCase {
  constructor(
    @inject(MOBILE_TYPES.DashboardsRepository)
    private readonly repository: IMobileDashboardsRepository,
  ) {}

  list(scope: DbScope): MobileSummary[] {
    return this.repository.list(scope);
  }

  find(scope: DbScope, id: number): MobileDashboard | null {
    return this.repository.find(scope, id);
  }

  get(scope: DbScope, id: number): MobileDashboard {
    return this.repository.get(scope, id);
  }

  create(scope: DbScope, body: unknown): MobileDashboard {
    return this.repository.create(scope, parseMobileCreate(body));
  }

  duplicate(scope: DbScope, id: number): MobileDashboard {
    return this.repository.duplicate(scope, id);
  }

  save(scope: DbScope, id: number, body: unknown): PutResult {
    const { baseRev, patch } = parseMobilePatch(body);
    return this.repository.put(scope, id, baseRev, patch);
  }

  remove(scope: DbScope, id: number, body: unknown): number {
    requireConfirm(body);
    this.repository.softDelete(scope, id);
    return id;
  }

  undelete(scope: DbScope, id: number): MobileDashboard {
    return this.repository.undelete(scope, id);
  }

  reorder(scope: DbScope, body: unknown): void {
    this.repository.setOrder(scope, parseOrderBody(body));
  }

  siteIndex(scope: DbScope, version: string): SiteIndex {
    return this.repository.siteIndex(scope, version);
  }
}
