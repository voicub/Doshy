import { HttpError } from '@/core/services/http/http.errors';
import type { DbScope } from '@/core/services/db/database.service.interface';
import { MAX_MOBILE, type MobileDashboard } from '@/features/mobile/domain/mobile-dashboard.model';
import {
  mobileNotFound,
  type MobilePatch,
  type NewMobile,
} from '@/features/mobile/domain/mobile-dashboard-input.utils';
import { MOBILE_UNDO_WINDOW_MS } from '@/features/mobile/domain/mobile-dashboards.constants';
import type {
  IMobileDashboardsRepository,
  PutResult,
  SiteIndex,
} from '@/features/mobile/domain/mobile-dashboards.repository.interface';
import { withoutEmbed } from '@/features/mobile/domain/mobile-tabs.utils';
import { buildTemplate } from '@/features/mobile/domain/mobile-templates.utils';
import { MAX_NAME, freeName } from '@/features/plans/domain/plan-identity.utils';
import { FakeBase } from '@test/support/fake-base';
import { makeMobileDashboard, patchAsChange, summaryOf } from './mobile-dashboard.fixture';

type Stored = { dashboard: MobileDashboard; deletedAt: number | null };

/**
 * In-memory `IMobileDashboardsRepository`: one database for every scope. It keeps what the SQLite one promises: revisions that only move on a real change,
 * a stale `baseRev` written nothing, soft delete for a week, the limit of dashboards and the order of the list.
 */
export class FakeMobileDashboardsRepository
  extends FakeBase<keyof IMobileDashboardsRepository>
  implements IMobileDashboardsRepository
{
  private rows: Stored[];
  private nextId: number;
  plans: SiteIndex['plans'] = [{ id: 1, name: 'Home', icon: 'house' }];

  constructor(seed: MobileDashboard[] = []) {
    super();
    this.rows = seed.map((dashboard) => ({ dashboard, deletedAt: null }));
    this.nextId = Math.max(0, ...seed.map((d) => d.id)) + 1;
  }

  private live(): MobileDashboard[] {
    return this.rows
      .filter((r) => r.deletedAt === null)
      .map((r) => r.dashboard)
      .sort((a, b) => a.sort - b.sort || a.id - b.id);
  }

  private nextSort(): number {
    return Math.max(0, ...this.rows.map((r) => r.dashboard.sort)) + 1;
  }

  private assertRoom(): void {
    if (this.live().length >= MAX_MOBILE)
      throw new HttpError(
        409,
        'too_many',
        `You can keep up to ${MAX_MOBILE} mobile dashboards. Delete one first.`,
      );
  }

  private replace(next: MobileDashboard): void {
    this.rows = this.rows.map((r) => (r.dashboard.id === next.id ? { ...r, dashboard: next } : r));
  }

  private add(dashboard: Omit<MobileDashboard, 'id' | 'sort'>): MobileDashboard {
    const made = { ...dashboard, id: this.nextId++, sort: this.nextSort() };
    this.rows = [...this.rows, { dashboard: made, deletedAt: null }];
    return made;
  }

  list(scope: DbScope) {
    this.record('list', [scope]);
    return this.live().map(summaryOf);
  }

  find(scope: DbScope, id: number) {
    this.record('find', [scope, id]);
    return this.live().find((d) => d.id === id) ?? null;
  }

  get(scope: DbScope, id: number) {
    this.record('get', [scope, id]);
    const found = this.live().find((d) => d.id === id);
    if (!found) throw mobileNotFound();
    return found;
  }

  create(scope: DbScope, input: NewMobile, now = Date.now()) {
    this.record('create', [scope, input, now]);
    this.assertRoom();
    const start = buildTemplate(input.template, []);
    const name =
      input.name ??
      freeName(
        start.name,
        this.live().map((d) => d.name),
      );
    return this.add({
      ...makeMobileDashboard(),
      ...start,
      name,
      planId: input.planId,
      haConnection: input.haConnection,
      density: 'comfortable',
      rev: 1,
      createdAt: now,
      updatedAt: now,
    });
  }

  duplicate(scope: DbScope, id: number, now = Date.now()) {
    this.record('duplicate', [scope, id, now]);
    this.assertRoom();
    const from = this.get(scope, id);
    const name = freeName(
      `${from.name.slice(0, MAX_NAME - 5)} copy`,
      this.live().map((d) => d.name),
    );
    return this.add({ ...from, name, rev: 1, createdAt: now, updatedAt: now });
  }

  put(
    scope: DbScope,
    id: number,
    baseRev: number,
    patch: MobilePatch,
    now = Date.now(),
  ): PutResult {
    this.record('put', [scope, id, baseRev, patch, now]);
    const cur = this.get(scope, id);
    if (cur.rev !== baseRev) return { ok: false, server: cur };
    const next = { ...cur, ...patchAsChange(patch) };
    if (patch.tabs) next.tabs = withoutEmbed(patch.tabs, id);
    if (JSON.stringify(next) === JSON.stringify(cur))
      return { ok: true, dashboard: cur, changed: false };
    const saved = { ...next, rev: cur.rev + 1, updatedAt: now };
    this.replace(saved);
    return { ok: true, dashboard: saved, changed: true };
  }

  softDelete(scope: DbScope, id: number, now = Date.now()) {
    this.record('softDelete', [scope, id, now]);
    this.get(scope, id);
    this.rows = this.rows.map((r) => (r.dashboard.id === id ? { ...r, deletedAt: now } : r));
  }

  undelete(scope: DbScope, id: number, now = Date.now()) {
    this.record('undelete', [scope, id, now]);
    const row = this.rows.find((r) => r.dashboard.id === id);
    if (!row) throw mobileNotFound();
    if (row.deletedAt === null) return row.dashboard;
    if (now - row.deletedAt > MOBILE_UNDO_WINDOW_MS)
      throw new HttpError(410, 'gone', 'That dashboard was deleted too long ago to bring back.');
    this.assertRoom();
    const back = { ...row.dashboard, sort: this.nextSort(), updatedAt: now };
    this.rows = this.rows.map((r) =>
      r.dashboard.id === id ? { dashboard: back, deletedAt: null } : r,
    );
    return back;
  }

  purgeExpired(scope: DbScope, now = Date.now()) {
    this.record('purgeExpired', [scope, now]);
    const before = this.rows.length;
    this.rows = this.rows.filter(
      (r) => r.deletedAt === null || r.deletedAt >= now - MOBILE_UNDO_WINDOW_MS,
    );
    return before - this.rows.length;
  }

  setOrder(scope: DbScope, ids: number[]) {
    this.record('setOrder', [scope, ids]);
    const live = this.live().map((d) => d.id);
    const first = [...new Set(ids)].filter((id) => live.includes(id));
    [...first, ...live.filter((id) => !first.includes(id))].forEach((id, i) => {
      this.replace({ ...this.get(scope, id), sort: i });
    });
  }

  siteIndex(scope: DbScope, version: string): SiteIndex {
    this.record('siteIndex', [scope, version]);
    return {
      app: 'doshy',
      version,
      mobile: this.live().map(({ id, name, icon }) => ({ id, name, icon })),
      plans: this.plans,
      defaultPlanId: this.plans[0]?.id ?? 0,
    };
  }
}
