import { createHash } from 'node:crypto';
import { ApiError, ConflictError, type ServerPlan } from '@/core/services/db/db-http.utils';
import type { ResourceInfo, ResourceList } from '@/core/services/db/db-resources.utils';
import type { Dashboard } from '@/features/plans/domain/dashboard.model';
import type { Version } from '@/features/plans/domain/plan-version.model';
import { MAX_PLANS, freeName } from '@/features/plans/domain/plan-identity.utils';
import { MAX_THUMB_BYTES } from '@/features/plans/domain/plans.constants';
import type {
  DashboardsAnswer,
  IPlansClient,
  NewPlanBody,
  PlanIdentityPatch,
  PlanReply,
  ServerSettings,
} from '@/features/plans/domain/plans.http.repository.interface';
import { FakeBase } from '@test/support/fake-base';

/** A plan the fake server starts with. `plan` absent or null = a dashboard with no drawing yet (revision 0). */
export type SeedPlan = {
  id?: number;
  name: string;
  plan?: unknown;
  format?: number;
  haConnection?: string | null;
};

type Row = {
  dashboard: Dashboard;
  plan: unknown;
  versions: Version[];
  /** when the plan was deleted (soft delete), else null */
  deletedAt: number | null;
};

const notHere = () => new ApiError(404, 'not_found', 'That plan does not exist (any more).');
const countOf = (plan: unknown, key: string): number => {
  const list = (plan as Record<string, unknown> | null | undefined)?.[key];
  return Array.isArray(list) ? list.length : 0;
};
const summaryOf = (plan: unknown) =>
  plan === null || plan === undefined
    ? null
    : {
        items: countOf(plan, 'items'),
        walls: countOf(plan, 'walls'),
        rooms: countOf(plan, 'rooms'),
      };
const sizeOf = (plan: unknown) => (plan == null ? 0 : JSON.stringify(plan).length);

/**
 * In-memory `IPlansClient`: it plays the server's side of /api/db/dashboards, /api/db/settings and /api/db/resources for the stores and the sync
 * engine. Revisions move on with every change, a stale base revision is a `ConflictError` with the server's copy, a missing or deleted plan is an
 * `ApiError` 404, the home plan and the last plan cannot be deleted, names are unique ignoring case, and the list carries an ETag that changes
 * whenever anything in it does. Automatic versions are not made (only the ones the server makes on purpose: a saved version, an overwrite, a restore).
 *
 * Another device is `serverEdit` (it saves a plan) and `serverDelete` (it deletes one). `failNext('fetchPlan', new NetError('x'))` is the network.
 */
export class FakePlansClient extends FakeBase<keyof IPlansClient> implements IPlansClient {
  private rows: Row[];
  private defaultId: number;
  private settings: ServerSettings = {};
  private resources: (ResourceInfo & { json?: unknown })[] = [];
  private nextId: number;
  private nextVersionId = 1;
  private listVersion = 1;
  private thumbs = new Map<number, number>();
  private snapshots = new Map<number, { plan: unknown; format: number }>();

  constructor(seed: { plans?: SeedPlan[]; defaultId?: number } = {}) {
    super();
    const plans = seed.plans ?? [{ name: 'Home', plan: null }];
    const withIds = plans.map((p, i) => ({ ...p, id: p.id ?? i + 1 }));
    this.nextId = Math.max(0, ...withIds.map((p) => p.id)) + 1;
    this.rows = withIds.map((p, i) => {
      const has = p.plan !== undefined && p.plan !== null;
      const dashboard: Dashboard = {
        id: p.id,
        name: p.name,
        icon: '',
        color: '',
        description: '',
        sort: i,
        createdAt: 1000,
        updatedAt: 1000,
        thumbRev: 0,
        rev: has ? 1 : 0,
        format: has ? (p.format ?? 15) : 0,
        bytes: has ? sizeOf(p.plan) : 0,
        summary: has ? summaryOf(p.plan) : null,
        haConnection: p.haConnection ?? null,
      };
      return { dashboard, plan: has ? p.plan : null, versions: [], deletedAt: null };
    });
    this.defaultId = seed.defaultId ?? withIds[0]?.id ?? 1;
  }

  // ---- what a test can read or do as "the server" ------------------------------------------------------------------------------------

  /** The plans that are not deleted, in the owner's order. */
  get dashboards(): Dashboard[] {
    return this.live().map((r) => r.dashboard);
  }

  /** The working plan the server holds for `id` (deleted plans included), with its revision. */
  stored(id: number): { plan: unknown; rev: number } {
    const row = this.rows.find((r) => r.dashboard.id === id);
    if (!row) throw notHere();
    return { plan: row.plan, rev: row.dashboard.rev };
  }

  versionsOf(id: number): Version[] {
    return this.rowOf(id, true).versions;
  }

  /** The settings rows as the server holds them, value only. */
  get savedSettings(): Record<string, unknown> {
    return Object.fromEntries(Object.entries(this.settings).map(([k, v]) => [k, v.value]));
  }

  /** The thumbnail revision a plan has been given. */
  thumbRevOf(id: number): number {
    return this.rowOf(id, true).dashboard.thumbRev;
  }

  /** Another device saves `plan` for `id` (the revision moves on). */
  serverEdit(id: number, plan: unknown): ServerPlan {
    const row = this.rowOf(id);
    return this.write(row, plan, row.dashboard.format || 15);
  }

  /** Another device deletes the plan. */
  serverDelete(id: number): void {
    this.rows = this.rows.map((r) => (r.dashboard.id === id ? { ...r, deletedAt: Date.now() } : r));
    this.listVersion++;
  }

  /** A settings row another device saved. */
  serverSetting(key: string, value: unknown): void {
    this.settings = { ...this.settings, [key]: { value, updatedAt: Date.now() } };
  }

  // ---- internals ---------------------------------------------------------------------------------------------------------------------

  private live(): Row[] {
    return this.rows
      .filter((r) => r.deletedAt === null)
      .sort((a, b) => a.dashboard.sort - b.dashboard.sort || a.dashboard.id - b.dashboard.id);
  }

  private rowOf(id: number, includeDeleted = false): Row {
    const row = this.rows.find((r) => r.dashboard.id === id);
    if (!row || (!includeDeleted && row.deletedAt !== null)) throw notHere();
    return row;
  }

  private replace(id: number, next: Row): Row {
    this.rows = this.rows.map((r) => (r.dashboard.id === id ? next : r));
    this.listVersion++;
    return next;
  }

  private patchRow(id: number, patch: Partial<Dashboard>): Dashboard {
    const row = this.rowOf(id, true);
    const dashboard = { ...row.dashboard, ...patch };
    this.replace(id, { ...row, dashboard });
    return dashboard;
  }

  private list(): DashboardsAnswer {
    return {
      list: { defaultId: this.defaultId, dashboards: this.dashboards },
      etag: `W/"${this.listVersion}"`,
    };
  }

  /** Keeps `plan` (as it was, in `format`) as a version of `row`. */
  private keep(row: Row, label: string, manual: boolean, plan: unknown, format: number): Row {
    const version: Version = {
      id: this.nextVersionId++,
      label,
      manual,
      rev: row.dashboard.rev,
      savedAt: Date.now(),
      changedAt: row.dashboard.updatedAt,
      bytes: sizeOf(plan),
      summary: summaryOf(plan),
    };
    this.snapshots.set(version.id, { plan, format });
    return { ...row, versions: [version, ...row.versions] };
  }

  private write(row: Row, plan: unknown, format: number, label?: string): ServerPlan {
    const now = Date.now();
    const kept =
      label !== undefined && row.plan !== null
        ? this.keep(row, label, false, row.plan, row.dashboard.format)
        : row;
    const rev = row.dashboard.rev + 1;
    const dashboard: Dashboard = {
      ...row.dashboard,
      rev,
      format,
      bytes: sizeOf(plan),
      summary: summaryOf(plan),
      updatedAt: now,
    };
    this.replace(row.dashboard.id, { ...kept, dashboard, plan });
    return { rev, updatedAt: now, format, plan };
  }

  private assertNameFree(name: string, exceptId: number): void {
    const taken = this.live().some(
      (r) => r.dashboard.id !== exceptId && r.dashboard.name.toLowerCase() === name.toLowerCase(),
    );
    if (taken) throw new ApiError(409, 'name_taken', 'Another plan already has that name.');
  }

  // ---- IPlansClient ------------------------------------------------------------------------------------------------------------------

  async fetchSettings(): Promise<ServerSettings> {
    await this.enter('fetchSettings', []);
    return this.settings;
  }

  async saveSettings(settings: Record<string, unknown>, keepalive?: boolean): Promise<void> {
    await this.enter('saveSettings', [settings, keepalive]);
    const now = Date.now();
    this.settings = {
      ...this.settings,
      ...Object.fromEntries(
        Object.entries(settings).map(([k, value]) => [k, { value, updatedAt: now }]),
      ),
    };
  }

  async fetchPlan(id: number, since?: number): Promise<PlanReply> {
    await this.enter('fetchPlan', [id, since]);
    const { dashboard, plan } = this.rowOf(id);
    if (dashboard.rev === 0) return { rev: 0, plan: null };
    if (since === dashboard.rev) return { rev: dashboard.rev, unchanged: true };
    return { rev: dashboard.rev, updatedAt: dashboard.updatedAt, format: dashboard.format, plan };
  }

  async savePlan(
    id: number,
    body: { plan: unknown; baseRev: number; format: number; overwrite?: boolean },
    keepalive?: boolean,
  ): Promise<{ rev: number; updatedAt: number; changed: boolean }> {
    await this.enter('savePlan', [id, body, keepalive]);
    const row = this.rowOf(id);
    const { dashboard } = row;
    if (dashboard.rev !== body.baseRev) {
      throw new ConflictError(
        dashboard.rev === 0
          ? null
          : {
              rev: dashboard.rev,
              updatedAt: dashboard.updatedAt,
              format: dashboard.format,
              plan: row.plan,
            },
      );
    }
    if (
      dashboard.rev > 0 &&
      dashboard.format === body.format &&
      JSON.stringify(row.plan) === JSON.stringify(body.plan)
    )
      return { rev: dashboard.rev, updatedAt: dashboard.updatedAt, changed: false };
    const saved = this.write(
      row,
      body.plan,
      body.format,
      body.overwrite ? 'Before overwrite' : undefined,
    );
    return { rev: saved.rev, updatedAt: saved.updatedAt, changed: true };
  }

  async fetchVersions(id: number): Promise<Version[]> {
    await this.enter('fetchVersions', [id]);
    return this.rowOf(id).versions;
  }

  async saveVersion(
    id: number,
    label = '',
    plan?: { plan: unknown; format: number },
  ): Promise<Version> {
    await this.enter('saveVersion', [id, label, plan]);
    const row = this.rowOf(id);
    const body = plan ?? { plan: row.plan, format: row.dashboard.format };
    if (!plan && row.dashboard.rev === 0)
      throw new ApiError(409, 'empty', 'There is no plan to save yet.');
    const kept = this.keep(
      row,
      label.trim().slice(0, 60) || 'Saved version',
      true,
      body.plan,
      body.format,
    );
    this.replace(id, kept);
    return kept.versions[0];
  }

  async restoreVersion(id: number, versionId: number): Promise<ServerPlan> {
    await this.enter('restoreVersion', [id, versionId]);
    const row = this.rowOf(id);
    const snapshot = row.versions.some((v) => v.id === versionId)
      ? this.snapshots.get(versionId)
      : undefined;
    if (!snapshot) throw new ApiError(404, 'not_found', 'That version no longer exists.');
    return this.write(row, snapshot.plan, snapshot.format, 'Before restore');
  }

  async fetchDashboards(): Promise<DashboardsAnswer> {
    await this.enter('fetchDashboards', []);
    return this.list();
  }

  async fetchDashboardsIfChanged(etag: string | null): Promise<DashboardsAnswer | null> {
    await this.enter('fetchDashboardsIfChanged', [etag]);
    return etag === `W/"${this.listVersion}"` ? null : this.list();
  }

  async createDashboard(body: NewPlanBody): Promise<Dashboard> {
    await this.enter('createDashboard', [body]);
    if (this.live().length >= MAX_PLANS)
      throw new ApiError(
        409,
        'too_many',
        `You can keep up to ${MAX_PLANS} plans. Delete one first.`,
      );
    const from = body.fromId === undefined ? null : this.rowOf(body.fromId);
    const name =
      body.name ??
      freeName(
        `${from?.dashboard.name ?? 'Plan'} copy`,
        this.live().map((r) => r.dashboard.name),
      );
    this.assertNameFree(name, 0);
    const id = this.nextId++;
    const plan = from ? from.plan : body.plan === undefined ? null : body.plan;
    const has = plan !== null;
    const now = Date.now();
    const dashboard: Dashboard = {
      id,
      name,
      icon: body.icon ?? from?.dashboard.icon ?? '',
      color: body.color ?? from?.dashboard.color ?? '',
      description: body.description ?? from?.dashboard.description ?? '',
      sort: Math.max(-1, ...this.rows.map((r) => r.dashboard.sort)) + 1,
      createdAt: now,
      updatedAt: now,
      thumbRev: 0,
      rev: has ? 1 : 0,
      format: has ? (from?.dashboard.format ?? body.format ?? 15) : 0,
      bytes: has ? sizeOf(plan) : 0,
      summary: has ? summaryOf(plan) : null,
      haConnection:
        body.haConnection !== undefined
          ? body.haConnection
          : (from?.dashboard.haConnection ?? null),
    };
    this.rows = [...this.rows, { dashboard, plan, versions: [], deletedAt: null }];
    this.listVersion++;
    return dashboard;
  }

  async patchDashboard(id: number, patch: PlanIdentityPatch): Promise<Dashboard> {
    await this.enter('patchDashboard', [id, patch]);
    this.rowOf(id);
    if (patch.name !== undefined) this.assertNameFree(patch.name, id);
    return this.patchRow(id, { ...patch, updatedAt: Date.now() });
  }

  async deleteDashboard(id: number): Promise<void> {
    await this.enter('deleteDashboard', [id]);
    this.rowOf(id);
    if (id === this.defaultId)
      throw new ApiError(
        409,
        'is_default',
        'This is the home plan. Make another plan the home plan first.',
      );
    if (this.live().length <= 1)
      throw new ApiError(409, 'last_plan', 'You need at least one plan.');
    this.serverDelete(id);
  }

  async undeleteDashboard(id: number): Promise<Dashboard> {
    await this.enter('undeleteDashboard', [id]);
    const row = this.rowOf(id, true);
    if (row.deletedAt === null) return row.dashboard;
    if (this.live().length >= MAX_PLANS)
      throw new ApiError(
        409,
        'too_many',
        `You can keep up to ${MAX_PLANS} plans. Delete one first.`,
      );
    const taken = this.live().some(
      (r) => r.dashboard.name.toLowerCase() === row.dashboard.name.toLowerCase(),
    );
    const name = taken ? `${row.dashboard.name} 2` : row.dashboard.name;
    this.replace(id, { ...row, deletedAt: null, dashboard: { ...row.dashboard, name } });
    return { ...row.dashboard, name };
  }

  async setDefaultDashboard(id: number): Promise<void> {
    await this.enter('setDefaultDashboard', [id]);
    this.rowOf(id);
    this.defaultId = id;
    this.listVersion++;
  }

  async setDashboardOrder(ids: number[]): Promise<void> {
    await this.enter('setDashboardOrder', [ids]);
    const live = this.live().map((r) => r.dashboard.id);
    const first = [...new Set(ids)].filter((id) => live.includes(id));
    const order = [...first, ...live.filter((id) => !first.includes(id))];
    this.rows = this.rows.map((r) => {
      const at = order.indexOf(r.dashboard.id);
      return at < 0 ? r : { ...r, dashboard: { ...r.dashboard, sort: at } };
    });
    this.listVersion++;
  }

  async putThumb(id: number, webp: Blob): Promise<number> {
    await this.enter('putThumb', [id, webp]);
    if (webp.size > MAX_THUMB_BYTES)
      throw new ApiError(413, 'too_big', 'That thumbnail is too large (64 KB at most).');
    this.rowOf(id);
    const thumbRev = (this.thumbs.get(id) ?? 0) + 1;
    this.thumbs.set(id, thumbRev);
    this.patchRow(id, { thumbRev });
    return thumbRev;
  }

  async fetchResources(kind?: string, inline?: boolean): Promise<ResourceList> {
    await this.enter('fetchResources', [kind, inline]);
    const rows = this.resources.filter((r) => !kind || r.kind === kind);
    return {
      resources: rows.map((r) => (inline ? r : { ...r, json: undefined })),
      totals: { count: rows.length, bytes: rows.reduce((n, r) => n + r.size, 0), limit: 1000 },
    };
  }

  async putResource(
    r: { id: string; kind: string; mime: string; name?: string; meta?: object },
    body: BodyInit,
    keepalive?: boolean,
  ): Promise<ResourceInfo & { deduped: boolean }> {
    await this.enter('putResource', [r, body, keepalive]);
    const text = String(body);
    const hash = createHash('sha1').update(text).digest('hex');
    const known = this.resources.find((x) => x.id === r.id);
    const info: ResourceInfo = {
      id: r.id,
      kind: r.kind,
      name: r.name ?? r.id,
      mime: r.mime,
      size: text.length,
      hash,
      meta: r.meta ?? null,
      createdAt: known?.createdAt ?? Date.now(),
    };
    const json = r.mime.includes('json') ? JSON.parse(text) : undefined;
    this.resources = [...this.resources.filter((x) => x.id !== r.id), { ...info, json }];
    return { ...info, deduped: known?.hash === hash };
  }

  async deleteResource(id: string): Promise<void> {
    await this.enter('deleteResource', [id]);
    this.resources = this.resources.filter((x) => x.id !== id); // a resource that is already gone counts as done
  }
}
