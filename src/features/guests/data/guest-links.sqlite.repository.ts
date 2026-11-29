// The guest links of the database (table `guest_links`, migration 5): make one, list a plan's links, revoke one, find one by the hash of the token in its address.
// The token is returned to the owner ONCE, when the link is made; the database keeps only its SHA-256, and the PIN only as a salted scrypt hash.
import { inject, injectable } from 'inversify';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';
import { DB_TYPES } from '@/core/services/db/db.types';
import { all, one, run, tx, type Row } from '@/core/services/db/sql.utils';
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
import type { IDashboardsRepository } from '@/features/plans/domain/dashboards.repository.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';

const asLink = (r: Row): GuestLink => ({
  id: String(r.id),
  dashboardId: Number(r.dashboard_id),
  pinHash: r.pin_hash == null ? null : String(r.pin_hash),
  pinSalt: r.pin_salt == null ? null : String(r.pin_salt),
  createdAt: Number(r.created_at),
  expiresAt: r.expires_at == null ? null : Number(r.expires_at),
  lastUsedAt: r.last_used_at == null ? null : Number(r.last_used_at),
  label: String(r.label),
  live: r.live === 1,
  location: r.location === 1,
});

@injectable()
export class GuestLinksSqliteRepository implements IGuestLinksRepository {
  constructor(
    @inject(DB_TYPES.DatabaseService) private readonly database: IDatabaseService,
    @inject(PLANS_TYPES.DashboardsRepository) private readonly dashboards: IDashboardsRepository,
  ) {}

  create(scope: DbScope, row: NewLinkRow): GuestLink {
    const db = this.database.open(scope);
    tx(db, () => {
      this.dashboards.require(scope, row.dashboardId);
      run(
        db,
        'DELETE FROM guest_links WHERE expires_at IS NOT NULL AND expires_at < ?',
        row.createdAt - KEEP_EXPIRED_MS,
      );
      if (
        Number(
          one(db, 'SELECT COUNT(*) AS n FROM guest_links WHERE dashboard_id = ?', row.dashboardId)?.n,
        ) >= MAX_LINKS_PER_PLAN
      ) {
        throw new HttpError(
          409,
          'too_many',
          `A plan can have ${MAX_LINKS_PER_PLAN} links at most. Remove one you no longer need.`,
        );
      }
      run(
        db,
        'INSERT INTO guest_links (id, dashboard_id, token_hash, pin_hash, pin_salt, created_at, expires_at, label, live, location) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        row.id,
        row.dashboardId,
        row.tokenHash,
        row.pinHash,
        row.pinSalt,
        row.createdAt,
        row.expiresAt,
        row.label,
        row.live ? 1 : 0,
        row.location ? 1 : 0,
      );
    });
    const saved = one(db, 'SELECT * FROM guest_links WHERE id = ?', row.id);
    if (!saved) throw new Error('the new guest link was not saved');
    return asLink(saved);
  }

  list(scope: DbScope, dashboardId: number): GuestLink[] {
    this.dashboards.require(scope, dashboardId);
    return all(
      this.database.open(scope),
      'SELECT * FROM guest_links WHERE dashboard_id = ? ORDER BY created_at DESC, id',
      dashboardId,
    ).map(asLink);
  }

  revoke(scope: DbScope, id: string): boolean {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(id)) return false;
    return (
      Number(run(this.database.open(scope), 'DELETE FROM guest_links WHERE id = ?', id).changes) > 0
    );
  }

  findByTokenHash(scope: DbScope, tokenHash: string): GuestLink | null {
    const row = one(
      this.database.open(scope),
      'SELECT * FROM guest_links WHERE token_hash = ?',
      tokenHash,
    );
    return row ? asLink(row) : null;
  }

  touch(scope: DbScope, link: GuestLink, now: number): void {
    if (link.lastUsedAt !== null && now - link.lastUsedAt < TOUCH_EVERY_MS) return;
    run(
      this.database.open(scope),
      'UPDATE guest_links SET last_used_at = ? WHERE id = ?',
      now,
      link.id,
    );
  }
}
