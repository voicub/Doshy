import type { DbScope } from '@/core/services/db/database.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import { badRequest } from '@/core/services/db/validate.utils';
import type { Dashboard, DashboardList } from '@/features/plans/domain/dashboard.model';
import {
  dashboardNotFound,
  type DashboardIdentity,
  type NewDashboard,
} from '@/features/plans/domain/dashboard-input.utils';
import type { IDashboardsRepository } from '@/features/plans/domain/dashboards.repository.interface';
import { freeName } from '@/features/plans/domain/plan-identity.utils';
import {
  MAX_DASHBOARDS,
  MAX_THUMB_BYTES,
  UNDO_WINDOW_MS,
} from '@/features/plans/domain/plans.constants';
import { FakeBase } from '@test/support/fake-base';
import { makeDashboard } from './dashboard.fixture';

type Stored = { dashboard: Dashboard; deletedAt: number | null; thumb: Buffer | null };

/**
 * In-memory `IDashboardsRepository`: one database for every scope. It keeps what the SQLite one promises: unique names (409), the limit of plans, the home
 * plan and the last plan cannot be deleted, soft delete for a week (410 after), a thumbnail that is a small WebP, and the order of the list.
 */
export class FakeDashboardsRepository
  extends FakeBase<keyof IDashboardsRepository>
  implements IDashboardsRepository
{
  private rows: Stored[];
  private nextId: number;
  private home: number;

  constructor(seed: Dashboard[] = [makeDashboard()]) {
    super();
    this.rows = seed.map((dashboard) => ({ dashboard, deletedAt: null, thumb: null }));
    this.nextId = Math.max(0, ...seed.map((d) => d.id)) + 1;
    this.home = seed[0]?.id ?? 0;
  }

  /** Whether a plan exists and is not deleted (for fakes that sit beside this one; records no call). */
  exists(id: number): boolean {
    return this.live().some((d) => d.id === id);
  }

  private live(): Dashboard[] {
    return this.rows
      .filter((r) => r.deletedAt === null)
      .map((r) => r.dashboard)
      .sort((a, b) => a.sort - b.sort || a.id - b.id);
  }

  private find(id: number): Dashboard {
    const found = this.live().find((d) => d.id === id);
    if (!found) throw dashboardNotFound();
    return found;
  }

  private put(next: Dashboard): Dashboard {
    this.rows = this.rows.map((r) => (r.dashboard.id === next.id ? { ...r, dashboard: next } : r));
    return next;
  }

  private assertNameFree(name: string, exceptId: number): void {
    if (this.live().some((d) => d.id !== exceptId && d.name.toLowerCase() === name.toLowerCase()))
      throw new HttpError(409, 'name_taken', 'Another plan already has that name.');
  }

  private assertRoom(): void {
    if (this.live().length >= MAX_DASHBOARDS)
      throw new HttpError(
        409,
        'too_many',
        `You can keep up to ${MAX_DASHBOARDS} plans. Delete one first.`,
      );
  }

  private nextSort(): number {
    return Math.max(0, ...this.rows.map((r) => r.dashboard.sort)) + 1;
  }

  list(scope: DbScope): DashboardList {
    this.record('list', [scope]);
    return { defaultId: this.defaultIdNow(), dashboards: this.live() };
  }

  private defaultIdNow(): number {
    return this.exists(this.home) ? this.home : (this.live()[0]?.id ?? 0);
  }

  get(scope: DbScope, id: number): Dashboard {
    this.record('get', [scope, id]);
    return this.find(id);
  }

  require(scope: DbScope, id: number): void {
    this.record('require', [scope, id]);
    this.find(id);
  }

  defaultId(scope: DbScope): number {
    this.record('defaultId', [scope]);
    return this.defaultIdNow();
  }

  create(scope: DbScope, input: NewDashboard, now = 1000): Dashboard {
    this.record('create', [scope, input, now]);
    this.assertRoom();
    const from = input.fromId === null ? null : this.find(input.fromId);
    const name =
      input.name ??
      (from
        ? freeName(
            `${from.name} copy`,
            this.live().map((d) => d.name),
          )
        : '');
    this.assertNameFree(name, 0);
    const made = makeDashboard({
      id: this.nextId++,
      name,
      icon: input.icon ?? from?.icon ?? '',
      color: input.color ?? from?.color ?? '',
      description: input.description ?? from?.description ?? '',
      haConnection: input.haConnection ?? from?.haConnection ?? null,
      sort: this.nextSort(),
      createdAt: now,
      updatedAt: now,
      rev: input.plan || from ? 1 : 0,
      format: input.plan?.format ?? from?.format ?? 0,
      bytes: input.plan ? Buffer.byteLength(input.plan.json) : (from?.bytes ?? 0),
    });
    this.rows = [...this.rows, { dashboard: made, deletedAt: null, thumb: null }];
    return made;
  }

  patch(scope: DbScope, id: number, patch: DashboardIdentity, now = 1000): Dashboard {
    this.record('patch', [scope, id, patch, now]);
    const cur = this.find(id);
    if (patch.name !== undefined) this.assertNameFree(patch.name, id);
    return this.put({
      ...cur,
      ...patch,
      haConnection: patch.haConnection ?? cur.haConnection,
      updatedAt: now,
    });
  }

  softDelete(scope: DbScope, id: number, now = 1000): void {
    this.record('softDelete', [scope, id, now]);
    this.find(id);
    if (this.defaultIdNow() === id)
      throw new HttpError(
        409,
        'is_default',
        'This is the home plan. Make another plan the home plan first.',
      );
    if (this.live().length <= 1)
      throw new HttpError(409, 'last_plan', 'You need at least one plan.');
    this.rows = this.rows.map((r) => (r.dashboard.id === id ? { ...r, deletedAt: now } : r));
  }

  undelete(scope: DbScope, id: number, now = 1000): Dashboard {
    this.record('undelete', [scope, id, now]);
    const row = this.rows.find((r) => r.dashboard.id === id);
    if (!row) throw dashboardNotFound();
    if (row.deletedAt === null) return row.dashboard;
    if (now - row.deletedAt > UNDO_WINDOW_MS)
      throw new HttpError(410, 'gone', 'That plan was deleted too long ago to bring back.');
    this.assertRoom();
    const back = freeName(
      row.dashboard.name,
      this.live().map((d) => d.name),
    );
    this.rows = this.rows.map((r) => (r === row ? { ...r, deletedAt: null } : r));
    return this.put({ ...row.dashboard, name: back, updatedAt: now });
  }

  purgeExpired(scope: DbScope, now = 1000): number {
    this.record('purgeExpired', [scope, now]);
    const keep = this.rows.filter(
      (r) => r.deletedAt === null || now - r.deletedAt <= UNDO_WINDOW_MS,
    );
    const gone = this.rows.length - keep.length;
    this.rows = keep;
    return gone;
  }

  setDefault(scope: DbScope, id: number): void {
    this.record('setDefault', [scope, id]);
    this.find(id);
    this.home = id;
  }

  setOrder(scope: DbScope, ids: number[]): void {
    this.record('setOrder', [scope, ids]);
    const live = this.live().map((d) => d.id);
    const first = [...new Set(ids)].filter((id) => live.includes(id));
    const order = [...first, ...live.filter((id) => !first.includes(id))];
    this.rows = this.rows.map((r) => {
      const at = order.indexOf(r.dashboard.id);
      return at < 0 ? r : { ...r, dashboard: { ...r.dashboard, sort: at } };
    });
  }

  setThumb(scope: DbScope, id: number, data: Buffer): number {
    this.record('setThumb', [scope, id, data]);
    if (data.length > MAX_THUMB_BYTES)
      throw new HttpError(413, 'too_big', 'That thumbnail is too large (64 KB at most).');
    if (data.toString('latin1', 0, 4) !== 'RIFF' || data.toString('latin1', 8, 12) !== 'WEBP')
      throw badRequest('A thumbnail must be a WebP image.');
    const cur = this.find(id);
    const next = this.put({ ...cur, thumbRev: cur.thumbRev + 1 });
    this.rows = this.rows.map((r) => (r.dashboard.id === id ? { ...r, thumb: data } : r));
    return next.thumbRev;
  }

  getThumb(scope: DbScope, id: number): { data: Buffer; rev: number } | null {
    this.record('getThumb', [scope, id]);
    const row = this.rows.find((r) => r.dashboard.id === id && r.deletedAt === null);
    return row?.thumb ? { data: row.thumb, rev: row.dashboard.thumbRev } : null;
  }
}
