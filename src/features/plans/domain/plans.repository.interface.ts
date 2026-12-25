import type { DbScope } from '@/core/services/db/database.service.interface';
import type { PlanInput } from './dashboard-input.utils';
import type { Version } from './plan-version.model';

/** `rev` counts every change of the working plan (optimistic concurrency); `format` is the client's persist version (starter-plan generation). */
export type WorkingPlan = { rev: number; updatedAt: number; format: number; json: string };

/** What a save of the working plan carries. */
export type PlanSave = {
  json: string;
  baseRev: number;
  format: number;
  summary?: string;
  /** a deliberate "keep mine" after a conflict: the replaced plan is always kept as a version first */
  overwrite?: boolean;
};

/** The outcome of a save: written (`changed` is false when nothing differed), or refused with the server's copy because `baseRev` was stale. */
export type PlanPutResult =
  | { ok: true; rev: number; updatedAt: number; changed: boolean }
  | { ok: false; server: WorkingPlan | null };

/**
 * The server's storage of a plan's working copy and its saved versions. Every method works on ONE dashboard's rows in the database of `scope`; refusals are
 * `HttpError`s (404 when the dashboard or version does not exist, 409 `empty`, 413). The plan text is a few MB: it is only read when it must be sent.
 */
export interface IPlansRepository {
  /** The working plan, or null when the dashboard has none yet. */
  getPlan(scope: DbScope, dashboardId: number): WorkingPlan | null;
  /** The working plan's revision without reading the plan itself, or null when there is none. */
  getPlanRev(scope: DbScope, dashboardId: number): number | null;
  /** Saves when `baseRev` is the latest revision, else writes nothing and returns the server copy. 404 when the dashboard is gone. */
  putPlan(scope: DbScope, dashboardId: number, input: PlanSave, now?: number): PlanPutResult;
  /** The versions, newest first, without their plans. */
  listVersions(scope: DbScope, dashboardId: number): Version[];
  /** "Save version now": keeps the working plan as a labelled version. 409 `empty` when there is none. */
  saveVersion(scope: DbScope, dashboardId: number, label: unknown, now?: number): Version;
  /** The plan text of one saved version (a bundle export reads it), 404 when the version is not this dashboard's. */
  getVersion(scope: DbScope, dashboardId: number, id: number): { format: number; json: string };
  /** Keeps a plan that is not the working plan as a saved version. */
  saveVersionOf(
    scope: DbScope,
    dashboardId: number,
    plan: PlanInput,
    label: unknown,
    now?: number,
  ): Version;
  /** Makes a saved version the working plan (the replaced plan is kept as a version first). A version of another dashboard is 404. */
  restoreVersion(scope: DbScope, dashboardId: number, id: number, now?: number): WorkingPlan;
}
