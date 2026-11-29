import { inject, injectable } from 'inversify';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';
import { DB_TYPES } from '@/core/services/db/db.types';
import { one } from '@/core/services/db/sql.utils';
import { homeOfPlan } from '@/core/services/home-assistant/ha-connections.utils';
import { isRecord } from '@/core/utils/guards.utils';
import type {
  IGuestSharedPlanRepository,
  PlanLook,
} from '@/features/guests/domain/guest-shared-plan.repository.interface';
import { planSettingsKey } from '@/features/plans/domain/plan-identity.utils';

/** What a guest link reads about its plan besides the plan itself: whether it is still there, how the owner looks at it, which home it shows. */
@injectable()
export class GuestSharedPlanSqliteRepository implements IGuestSharedPlanRepository {
  constructor(@inject(DB_TYPES.DatabaseService) private readonly database: IDatabaseService) {}

  alive(scope: DbScope, dashboardId: number): boolean {
    return !!one(
      this.database.open(scope),
      'SELECT 1 AS ok FROM dashboards WHERE id = ? AND deleted_at IS NULL',
      dashboardId,
    );
  }

  look(scope: DbScope, dashboardId: number): PlanLook {
    try {
      const row = one(
        this.database.open(scope),
        'SELECT value FROM settings WHERE key = ?',
        planSettingsKey(dashboardId),
      );
      const saved: unknown = row ? JSON.parse(String(row.value)) : null;
      const state = isRecord(saved) && isRecord(saved.state) ? saved.state : {};
      return {
        environment: state.environment === 'garden' ? 'garden' : 'studio',
        cutaway: state.cutaway !== false,
      };
    } catch {
      return { environment: 'studio', cutaway: true };
    }
  }

  homeOf(scope: DbScope, dashboardId: number): string | null {
    return homeOfPlan(this.database.open(scope), dashboardId);
  }
}
