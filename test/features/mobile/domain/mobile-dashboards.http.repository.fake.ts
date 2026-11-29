import { ApiError } from '@/core/services/db/db-http.utils';
import type { MobileDashboard } from '@/features/mobile/domain/mobile-dashboard.model';
import type { MobilePatch } from '@/features/mobile/domain/mobile-dashboard-input.utils';
import { MobileConflict } from '@/features/mobile/domain/mobile-dashboards.errors';
import type {
  IMobileDashboardsClient,
  NewMobileBody,
} from '@/features/mobile/domain/mobile-dashboards.http.repository.interface';
import { buildTemplate } from '@/features/mobile/domain/mobile-templates.utils';
import { FakeBase } from '@test/support/fake-base';
import { makeMobileDashboard, patchAsChange, summaryOf } from './mobile-dashboard.fixture';

/**
 * In-memory `IMobileDashboardsClient`: it plays the server's side of /api/db/mobile for the store, a revision that moves on a change, a
 * conflict for a stale base, soft delete and a missing dashboard as an `ApiError` 404. `serverEdit` is another device saving.
 */
export class FakeMobileDashboardsClient
  extends FakeBase<keyof IMobileDashboardsClient>
  implements IMobileDashboardsClient
{
  private rows: MobileDashboard[];
  private gone: MobileDashboard[] = [];
  private nextId: number;

  constructor(seed: MobileDashboard[] = []) {
    super();
    this.rows = seed;
    this.nextId = Math.max(0, ...seed.map((d) => d.id)) + 1;
  }

  /** The dashboards the server holds now, in order. */
  get stored(): MobileDashboard[] {
    return [...this.rows].sort((a, b) => a.sort - b.sort);
  }

  /** Another device saves `patch` (the revision moves on). */
  serverEdit(id: number, patch: Partial<MobileDashboard>): MobileDashboard {
    const cur = this.find(id);
    const next = { ...cur, ...patch, rev: cur.rev + 1 };
    this.rows = this.rows.map((d) => (d.id === id ? next : d));
    return next;
  }

  private find(id: number): MobileDashboard {
    const found = this.rows.find((d) => d.id === id);
    if (!found)
      throw new ApiError(404, 'not_found', 'That mobile dashboard does not exist (any more).');
    return found;
  }

  async list() {
    await this.enter('list', []);
    return this.stored.map(summaryOf);
  }

  async get(id: number) {
    await this.enter('get', [id]);
    return this.find(id);
  }

  async create(body: NewMobileBody) {
    await this.enter('create', [body]);
    const start = buildTemplate(body.template ?? 'blank', []);
    const made = makeMobileDashboard({
      ...start,
      id: this.nextId++,
      name: body.name ?? start.name,
      planId: body.planId ?? null,
      haConnection: body.haConnection ?? null,
      sort: this.rows.length + 1,
    });
    this.rows = [...this.rows, made];
    return made;
  }

  async save(id: number, baseRev: number, patch: MobilePatch, keepalive?: boolean) {
    await this.enter('save', [id, baseRev, patch, keepalive]);
    const cur = this.find(id);
    if (cur.rev !== baseRev) throw new MobileConflict(cur);
    const next = { ...cur, ...patchAsChange(patch) };
    if (JSON.stringify(next) === JSON.stringify(cur)) return cur;
    return this.serverEdit(id, patchAsChange(patch));
  }

  async remove(id: number) {
    await this.enter('remove', [id]);
    const cur = this.find(id);
    this.rows = this.rows.filter((d) => d.id !== id);
    this.gone = [...this.gone, cur];
    return { undoId: id };
  }

  async undelete(id: number) {
    await this.enter('undelete', [id]);
    const back = this.gone.find((d) => d.id === id);
    if (!back)
      throw new ApiError(404, 'not_found', 'That mobile dashboard does not exist (any more).');
    this.gone = this.gone.filter((d) => d.id !== id);
    const restored = { ...back, sort: Math.max(0, ...this.rows.map((d) => d.sort)) + 1 }; // back at the end of the list, as the server does
    this.rows = [...this.rows, restored];
    return restored;
  }

  async duplicate(id: number) {
    await this.enter('duplicate', [id]);
    const from = this.find(id);
    const copy = {
      ...from,
      id: this.nextId++,
      name: `${from.name} copy`,
      rev: 1,
      sort: this.rows.length + 1,
    };
    this.rows = [...this.rows, copy];
    return copy;
  }

  async setOrder(ids: number[]) {
    await this.enter('setOrder', [ids]);
    const order = [
      ...ids.filter((id) => this.rows.some((d) => d.id === id)),
      ...this.stored.map((d) => d.id).filter((id) => !ids.includes(id)),
    ];
    this.rows = this.rows.map((d) => ({ ...d, sort: order.indexOf(d.id) }));
  }
}
