import type { DbScope } from '@/core/services/db/database.service.interface';
import type { Dashboard, DashboardList } from '@/features/plans/domain/dashboard.model';
import type {
  DashboardIdentity,
  NewDashboard,
} from '@/features/plans/domain/dashboard-input.utils';

/**
 * The server's storage of dashboards (the UI calls them plans): identity, order, the home plan and thumbnails (docs/plans.md). Deleting is soft for a week.
 * `now` is the clock of a write (milliseconds; tests pass theirs). Every method works on the database of `scope`; refusals are `HttpError`s (400, 404, 409, 410, 413).
 */
export interface IDashboardsRepository {
  /** Every plan that is not deleted, in the owner's order, with the home plan's id. Never reads a plan's text. */
  list(scope: DbScope): DashboardList;
  /** One plan; 404 when it does not exist (any more). */
  get(scope: DbScope, id: number): Dashboard;
  /** Throws 404 unless the plan exists and is not deleted. */
  require(scope: DbScope, id: number): void;
  /** The home plan: never a deleted one. */
  defaultId(scope: DbScope): number;
  /** A new plan, or a copy of one (`fromId`). An explicit name that is taken is 409 `name_taken`; 409 `too_many` at the limit. */
  create(scope: DbScope, input: NewDashboard, now?: number): Dashboard;
  /** Changes the identity (name, icon, colour, description, home). 409 `name_taken`. */
  patch(scope: DbScope, id: number, patch: DashboardIdentity, now?: number): Dashboard;
  /** Hides a plan for a week. 409 `is_default` for the home plan, `last_plan` for the only plan. */
  softDelete(scope: DbScope, id: number, now?: number): void;
  /** Brings a deleted plan back (within the undo window; 410 after). One that is already back is fine. */
  undelete(scope: DbScope, id: number, now?: number): Dashboard;
  /** Really removes plans deleted more than a week ago with their versions and settings; returns how many went. */
  purgeExpired(scope: DbScope, now?: number): number;
  /** Makes a plan the home plan. */
  setDefault(scope: DbScope, id: number): void;
  /** The plans listed in `ids` come first in that order, the others follow in their current order. Ids that are not plans are ignored. */
  setOrder(scope: DbScope, ids: number[]): void;
  /** Keeps a WebP thumbnail (at most 64 KB) and returns the new `thumbRev`. */
  setThumb(scope: DbScope, id: number, data: Buffer): number;
  /** The thumbnail bytes and their revision, or null when the plan has none. */
  getThumb(scope: DbScope, id: number): { data: Buffer; rev: number } | null;
}
