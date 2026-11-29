import type { DbScope } from '@/core/services/db/database.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import type { GuestLink } from '@/features/guests/domain/guest-link.model';
import {
  KEEP_EXPIRED_MS,
  MAX_LINKS_PER_PLAN,
  TOUCH_EVERY_MS,
} from '@/features/guests/domain/guest-links.constants';
import type {
  IGuestLinksRepository,
  NewLinkRow,
} from '@/features/guests/domain/guest-links.repository.interface';
import { FakeBase } from '@test/support/fake-base';

/** In-memory `IGuestLinksRepository`: unknown plans are 404 (`plans` lists the ones that exist), ten links a plan, newest first, old expired links dropped when one is made. */
export class FakeGuestLinksRepository
  extends FakeBase<keyof IGuestLinksRepository>
  implements IGuestLinksRepository
{
  private rows: (GuestLink & { tokenHash: string })[] = [];

  constructor(private readonly plans: number[] = [1]) {
    super();
  }

  /** What is stored now, token hashes included (what a stolen database would show). */
  get stored(): readonly (GuestLink & { tokenHash: string })[] {
    return this.rows;
  }

  create(scope: DbScope, row: NewLinkRow): GuestLink {
    this.record('create', [scope, row]);
    this.requirePlan(row.dashboardId);
    this.rows = this.rows.filter(
      (r) => r.expiresAt === null || r.expiresAt >= row.createdAt - KEEP_EXPIRED_MS,
    );
    if (this.rows.filter((r) => r.dashboardId === row.dashboardId).length >= MAX_LINKS_PER_PLAN)
      throw new HttpError(409, 'too_many', 'Too many links.');
    const { tokenHash, ...link } = { ...row, lastUsedAt: null as number | null };
    const stored: GuestLink = { ...link, pinHash: row.pinHash, pinSalt: row.pinSalt };
    this.rows = [...this.rows, { ...stored, tokenHash }];
    return stored;
  }

  list(scope: DbScope, dashboardId: number): GuestLink[] {
    this.record('list', [scope, dashboardId]);
    this.requirePlan(dashboardId);
    return this.rows
      .filter((r) => r.dashboardId === dashboardId)
      .sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
  }

  revoke(scope: DbScope, id: string): boolean {
    this.record('revoke', [scope, id]);
    const had = this.rows.some((r) => r.id === id);
    this.rows = this.rows.filter((r) => r.id !== id);
    return had;
  }

  findByTokenHash(scope: DbScope, tokenHash: string): GuestLink | null {
    this.record('findByTokenHash', [scope, tokenHash]);
    return this.rows.find((r) => r.tokenHash === tokenHash) ?? null;
  }

  touch(scope: DbScope, link: GuestLink, now: number): void {
    this.record('touch', [scope, link, now]);
    if (link.lastUsedAt !== null && now - link.lastUsedAt < TOUCH_EVERY_MS) return;
    this.rows = this.rows.map((r) => (r.id === link.id ? { ...r, lastUsedAt: now } : r));
  }

  private requirePlan(id: number): void {
    if (!this.plans.includes(id)) throw new HttpError(404, 'not_found', 'No such plan.');
  }
}
