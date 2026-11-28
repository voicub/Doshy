import type { ServerPlan } from '@/core/services/db/db-http.utils';
import type { ResourceInfo, ResourceList } from '@/core/services/db/db-resources.utils';
import type { Dashboard, DashboardList } from '@/features/plans/domain/dashboard.model';
import type { Version } from '@/features/plans/domain/plan-version.model';

/** The settings rows of the server: one JSON value per store name, with when it last changed. */
export type ServerSettings = Record<string, { value: unknown; updatedAt: number }>;

/** The working plan; with `since`, an unchanged plan comes back as `{ rev, unchanged: true }` and a plan with no drawing yet as `{ rev, plan: null }`. */
export type PlanReply = ServerPlan | { rev: number; plan: null } | { rev: number; unchanged: true };

/** Every plan with the numbers the switcher shows, and the ETag to hand back to `fetchDashboardsIfChanged`. */
export type DashboardsAnswer = { list: DashboardList; etag: string | null };

/** What a new plan starts from: `plan` + `format` (blank, template, imported file), or `fromId` (a copy of another plan's working plan; its versions are not copied). */
export type NewPlanBody = {
  name?: string;
  icon?: string;
  color?: string;
  description?: string;
  plan?: unknown;
  format?: number;
  fromId?: number;
  /** a connection id; null or absent = the main home */
  haConnection?: string | null;
};

export type PlanIdentityPatch = {
  name?: string;
  icon?: string;
  color?: string;
  description?: string;
  haConnection?: string | null;
};

/**
 * The browser's way to the plans: typed calls to /api/db/dashboards, /api/db/settings and the pieces kept as resources. Failures are the errors of
 * `@/core/services/db/db-http.utils`: `NetError` (try again later), `ApiError` (the server said no), `ConflictError` (another device saved first).
 */
export interface IPlansClient {
  fetchSettings(): Promise<ServerSettings>;
  saveSettings(settings: Record<string, unknown>, keepalive?: boolean): Promise<void>;

  /** Plan `id`'s working plan. A plan that does not exist (any more) is an `ApiError` 404. */
  fetchPlan(id: number, since?: number): Promise<PlanReply>;
  savePlan(
    id: number,
    body: { plan: unknown; baseRev: number; format: number; overwrite?: boolean },
    keepalive?: boolean,
  ): Promise<{ rev: number; updatedAt: number; changed: boolean }>;
  fetchVersions(id: number): Promise<Version[]>;
  /** "Save version now" for plan `id`. An empty label becomes "Saved version". With `plan`, that plan (not the working one) is kept as the version. */
  saveVersion(
    id: number,
    label?: string,
    plan?: { plan: unknown; format: number },
  ): Promise<Version>;
  /** Makes a saved version its working plan; the reply is the new working plan. */
  restoreVersion(id: number, versionId: number): Promise<ServerPlan>;

  fetchDashboards(): Promise<DashboardsAnswer>;
  /** The list again, or null when `etag` (from the last answer) still matches (a 304: nothing was sent). */
  fetchDashboardsIfChanged(etag: string | null): Promise<DashboardsAnswer | null>;
  createDashboard(body: NewPlanBody): Promise<Dashboard>;
  patchDashboard(id: number, patch: PlanIdentityPatch): Promise<Dashboard>;
  /** Soft delete: the plan can be brought back with `undeleteDashboard` for a week. 409 for the home plan and the last plan. */
  deleteDashboard(id: number): Promise<void>;
  undeleteDashboard(id: number): Promise<Dashboard>;
  setDefaultDashboard(id: number): Promise<void>;
  setDashboardOrder(ids: number[]): Promise<void>;
  /** Keeps a WebP thumbnail (at most 64 KB) for plan `id`. Returns the new `thumbRev`. */
  putThumb(id: number, webp: Blob): Promise<number>;

  /** The custom pieces the server keeps (resources of kind "piece"). */
  fetchResources(kind?: string, inline?: boolean): Promise<ResourceList>;
  putResource(
    r: { id: string; kind: string; mime: string; name?: string; meta?: object },
    body: BodyInit,
    keepalive?: boolean,
  ): Promise<ResourceInfo & { deduped: boolean }>;
  deleteResource(id: string): Promise<void>;
}
