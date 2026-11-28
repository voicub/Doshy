import type { MobileDashboard, MobileSummary } from './mobile-dashboard.model';
import type { MobilePatch } from './mobile-dashboard-input.utils';
import type { MobileTemplateId } from './mobile-templates.utils';

export type NewMobileBody = {
  name?: string;
  template?: MobileTemplateId;
  planId?: number | null;
  haConnection?: string | null;
};

/**
 * The browser's way to the mobile dashboards: typed calls to /api/db/mobile that clean what comes back. Failures are the errors of `@/lib/dbApi`
 * (`NetError`: try again later, `ApiError`: the server said no, a missing dashboard is a 404) and, for a save, `MobileConflict`.
 */
export interface IMobileDashboardsClient {
  /** Every dashboard (name, icon, number of cards) in the owner's order. */
  list(): Promise<MobileSummary[]>;
  /** One dashboard with its cards. */
  get(id: number): Promise<MobileDashboard>;
  create(body: NewMobileBody): Promise<MobileDashboard>;
  /** Saves changes made on top of revision `baseRev`. A stale revision throws `MobileConflict` carrying the server's copy. `keepalive` lets it outlive a closing page. */
  save(
    id: number,
    baseRev: number,
    patch: MobilePatch,
    keepalive?: boolean,
  ): Promise<MobileDashboard>;
  /** Soft delete: `undelete` brings it back for a week. */
  remove(id: number): Promise<{ undoId: number }>;
  undelete(id: number): Promise<MobileDashboard>;
  duplicate(id: number): Promise<MobileDashboard>;
  setOrder(ids: number[]): Promise<void>;
}
