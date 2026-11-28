import type { DbScope } from '@/core/services/db/database.service.interface';
import type { Dashboard, DashboardList } from '@/features/plans/domain/dashboard.model';
import type { Version } from '@/features/plans/domain/plan-version.model';
import type {
  PlanPutResult,
  WorkingPlan,
} from '@/features/plans/domain/plans.repository.interface';

/** What a read of the working plan answers: nothing newer than `since`, no plan yet, or the plan. */
export type PlanRead =
  { kind: 'unchanged'; rev: number } | { kind: 'empty' } | { kind: 'plan'; plan: WorkingPlan };

/**
 * What the routes of /api/db/dashboards do, one call each. Bodies arrive as read JSON (`unknown`) and are checked here (400 for a bad body, 413 for a plan
 * over 5 MB), so a route only reads the request and shapes the reply.
 */
export interface IPlansUseCase {
  list(scope: DbScope): DashboardList;
  /** `{ name, icon?, color?, description?, plan?, format? }` or `{ fromId, name? }`. */
  create(scope: DbScope, body: unknown): Dashboard;
  /** Any of `{ name, icon, color, description, haConnection }`. */
  patch(scope: DbScope, id: number, body: unknown): Dashboard;
  remove(scope: DbScope, id: number): void;
  undelete(scope: DbScope, id: number): Dashboard;
  /** `{ id }`: make a plan the home plan. */
  setDefault(scope: DbScope, body: unknown): void;
  /** `{ ids }`: those first, in that order, the others follow. */
  reorder(scope: DbScope, body: unknown): void;
  /** The working plan (404 when the dashboard is gone). With `since` equal to the current revision only `unchanged` comes back. */
  readPlan(scope: DbScope, id: number, since: string | null): PlanRead;
  /** `{ plan, baseRev, format, overwrite? }`; a stale `baseRev` comes back as `{ ok: false, server }` and writes nothing. */
  savePlan(scope: DbScope, id: number, body: unknown): PlanPutResult;
  /** The versions, newest first (404 when the dashboard is gone). */
  versions(scope: DbScope, id: number): Version[];
  /** `{ label? }` keeps the working plan; `{ label, plan, format }` keeps that plan instead. */
  saveVersion(scope: DbScope, id: number, body: unknown): Version;
  /** `{ id }`: the version to restore. Returns the new working plan. */
  restore(scope: DbScope, id: number, body: unknown): WorkingPlan;
  /** The thumbnail, 404 when the plan has none. */
  thumb(scope: DbScope, id: number): { data: Buffer; rev: number };
  /** Keeps the WebP bytes (400 not WebP, 413 over 64 KB); returns `thumbRev`. */
  setThumb(scope: DbScope, id: number, data: Buffer): number;
}
