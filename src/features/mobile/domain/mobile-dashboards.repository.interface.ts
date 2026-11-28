import type { DbScope } from '@/core/services/db/database.service.interface';
import type { MobileDashboard, MobileSummary } from './mobile-dashboard.model';
import type { MobilePatch, NewMobile } from './mobile-dashboard-input.utils';

/** The outcome of a save: written (`changed` is false when nothing differed), or refused because the caller's `baseRev` was stale. */
export type PutResult =
  | { ok: true; dashboard: MobileDashboard; changed: boolean }
  | { ok: false; server: MobileDashboard };

/** What Home Assistant's integration may learn about this Doshy (docs/home-assistant.md): names and icons only, never cards, entities or secrets. */
export type SiteIndex = {
  app: 'doshy';
  version: string;
  mobile: { id: number; name: string; icon: string }[];
  plans: { id: number; name: string; icon: string }[];
  defaultPlanId: number;
};

/**
 * The server's storage of mobile dashboards (docs/mobile.md). Saving is optimistic: `put` carries the revision the caller last saw and a stale one is refused with the
 * current dashboard. Deleting is soft for a week. `now` is the clock of a write (milliseconds; tests pass theirs). Every method works on the database of `scope`; refusals are `HttpError`s (404, 409 `too_many`, 410 `gone`).
 */
export interface IMobileDashboardsRepository {
  /** Every dashboard that is not deleted, in the owner's order, without the cards (only how many there are in all tabs). */
  list(scope: DbScope): MobileSummary[];
  /** The dashboard, or null when it does not exist (any more): for pages that answer 404 themselves. */
  find(scope: DbScope, id: number): MobileDashboard | null;
  /** The dashboard; 404 when it does not exist (any more). */
  get(scope: DbScope, id: number): MobileDashboard;
  /** A new dashboard from a template (revision 1). An omitted name becomes the template's, made unique. */
  create(scope: DbScope, input: NewMobile, now?: number): MobileDashboard;
  /** A copy with the same cards and look ("<name> copy", made unique), at the end of the list. */
  duplicate(scope: DbScope, id: number, now?: number): MobileDashboard;
  /** Saves `patch` when `baseRev` is the latest revision, else writes nothing and returns the server's copy. A save that changes nothing keeps the revision. */
  put(scope: DbScope, id: number, baseRev: number, patch: MobilePatch, now?: number): PutResult;
  /** Hides a dashboard for a week (see `undelete`). */
  softDelete(scope: DbScope, id: number, now?: number): void;
  /** Brings a deleted dashboard back (within the undo window; 410 after). One that is already back is fine. */
  undelete(scope: DbScope, id: number, now?: number): MobileDashboard;
  /** Really removes dashboards deleted more than a week ago; returns how many went. */
  purgeExpired(scope: DbScope, now?: number): number;
  /** The dashboards listed in `ids` come first in that order, the others follow in their current order. Ids that are not dashboards are ignored. */
  setOrder(scope: DbScope, ids: number[]): void;
  /** Names and icons of the mobile dashboards and of the plans, for Home Assistant's integration. */
  siteIndex(scope: DbScope, version: string): SiteIndex;
}
