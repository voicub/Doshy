import type { ServerPlan } from '@/core/services/db/db-http.utils';
import type { IDocumentSync } from '@/core/services/db/document-sync.service.interface';
import type { StashEntry } from '@/core/services/sync-status.store';
import type { DashboardList } from '@/features/plans/domain/dashboard.model';

/**
 * The browser's plan sync engine (docs/database.md, docs/multi-plan-design.md): it keeps every persisted store's local copy in step with the server,
 * knows which plan is on screen, switches plans, keeps the plans this device replaces and settles conflicts. Other features resolve it with
 * `getInjection<IPlanSync>(PLANS_TYPES.PlanSync)` inside the method that needs it (never at import time).
 */
export interface IPlanSync extends IDocumentSync {
  /** Sends everything unsaved now (before saving a version, say). Never throws. */
  flushNow(): Promise<void>;
  /** After a backup import: forgets this device's copy (it must not overwrite the restored data), keeps the plan in the stash, and reloads the page to read everything fresh from the server. */
  discardLocalAndReload(): void;
  /** The plan on screen, null until the first sync decided it. */
  activePlanId(): number | null;
  /** Shows a plan the server just returned (after "Restore" in the Data panel). */
  adoptServerPlan(plan: ServerPlan): void;
  /** Reads the plan list now (after this device changed a plan). When the plan on screen is gone the screen moves to the home plan. */
  refreshPlans(): Promise<DashboardList>;
  /** Shows another plan. Everything unsaved is sent first; refuses with `SwitchRefused` while anything is waiting. An `ApiError` 404 means the plan is gone. */
  switchPlanTo(id: number): Promise<void>;
  /** Clears the one-time "plan missing / removed" message. */
  dismissPlanNotice(): void;
  /** The two choices when this device and the server hold different plans. */
  resolveConflict(choice: 'server' | 'mine'): Promise<void>;
  /** The kept plans of the plan on screen, newest first. */
  stashEntries(): StashEntry[];
  /** Makes a kept plan the plan on screen again (the one being replaced is kept first). */
  restoreStash(entry: StashEntry): void;
  /** The user has seen this kept plan and wants no banner for it. */
  dismissStash(entry: StashEntry): void;
}
