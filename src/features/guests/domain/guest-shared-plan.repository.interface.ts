import type { DbScope } from '@/core/services/db/database.service.interface';

/** How the owner looks at a plan: two of the view settings kept beside it. */
export type PlanLook = { environment: 'studio' | 'garden'; cutaway: boolean };

/** What a guest link needs to know about the plan it shows, besides the plan itself (read through the plans and models contracts). */
export interface IGuestSharedPlanRepository {
  /** Is this plan still there (not deleted)? */
  alive(scope: DbScope, dashboardId: number): boolean;
  /** Studio or garden surroundings and whether the walls are cut away; the defaults when there are none or they cannot be read. */
  look(scope: DbScope, dashboardId: number): PlanLook;
  /** Which Home Assistant the plan shows (a connection id; null = the main home). */
  homeOf(scope: DbScope, dashboardId: number): string | null;
}
