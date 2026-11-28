import type { DbScope } from '@/core/services/db/database.service.interface';
import type { MobileDashboard, MobileSummary } from './mobile-dashboard.model';
import type { PutResult, SiteIndex } from './mobile-dashboards.repository.interface';

/**
 * What the routes of /api/db/mobile do, one call each. Bodies arrive as read JSON (`unknown`) and are checked here, so a route only reads the request
 * and shapes the reply.
 */
export interface IMobileDashboardsUseCase {
  list(scope: DbScope): MobileSummary[];
  /** The dashboard, or null when it does not exist (any more). */
  find(scope: DbScope, id: number): MobileDashboard | null;
  get(scope: DbScope, id: number): MobileDashboard;
  /** `{ name?, template?, planId?, haConnection? }`; 400 for a body that is not that. */
  create(scope: DbScope, body: unknown): MobileDashboard;
  duplicate(scope: DbScope, id: number): MobileDashboard;
  /** `{ baseRev, ...changes }`; a stale `baseRev` comes back as `{ ok: false, server }` and writes nothing. */
  save(scope: DbScope, id: number, body: unknown): PutResult;
  /** `{ confirm: true }` is required (a stray request never deletes). Returns the id to hand to `undelete`. */
  remove(scope: DbScope, id: number, body: unknown): number;
  undelete(scope: DbScope, id: number): MobileDashboard;
  /** `{ ids }`: those first, in that order, the others follow. */
  reorder(scope: DbScope, body: unknown): void;
  siteIndex(scope: DbScope, version: string): SiteIndex;
}
