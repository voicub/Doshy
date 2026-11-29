import type { DatabaseSync } from 'node:sqlite';
import { injectable } from 'inversify';
import type { ISettingKeyGuard } from '@/core/services/db/settings.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import { requireDashboard } from './dashboards.datasource';
import { PLAN_SETTINGS_KEY } from '@/features/plans/domain/plans.constants';

/**
 * A plan's own settings live under `housey-plan.<id>` and only for a plan that exists: the bare legacy `housey-plan` (what a tab opened before
 * multi-plan still sends) and keys for a missing or deleted plan are refused, so nothing orphaned or in the old shape can pile up.
 */
@injectable()
export class PlanSettingsKeyGuard implements ISettingKeyGuard {
  check(db: DatabaseSync, key: string): void {
    if (key !== 'housey-plan' && !key.startsWith('housey-plan.')) return;
    const id = PLAN_SETTINGS_KEY.exec(key)?.[1];
    if (id === undefined)
      throw new HttpError(400, 'bad_key', "A plan's settings are kept as housey-plan.<plan id>.");
    requireDashboard(db, Number(id));
  }
}
