import type { DatabaseSync } from 'node:sqlite';
import { inject, injectable } from 'inversify';
import { isRecord } from '@/core/utils/guards.utils';
import { MAX_NAME, freeName } from '@/features/plans/domain/plan-identity.utils';
import {
  MAX_MOBILE,
  allCards,
  cleanColumns,
  cleanMobileConfig,
  cleanMobileIcon,
  type MobileConfig,
  type MobileDashboard,
  type MobileSummary,
} from '@/features/mobile/domain/mobile-dashboard.model';
import { withoutEmbed } from '@/features/mobile/domain/mobile-tabs.utils';
import { buildTemplate, type TemplateRoom } from '@/features/mobile/domain/mobile-templates.utils';
import { requireHome } from '@/core/services/home-assistant/ha-connections.utils';
import type { IDashboardsRepository } from '@/features/plans/domain/dashboards.repository.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import { HttpError } from '@/core/services/http/http.errors';
import { all, one, run, tx, type Row } from '@/core/services/db/sql.utils';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';
import { DB_TYPES } from '@/core/services/db/db.types';
import { MOBILE_UNDO_WINDOW_MS } from '@/features/mobile/domain/mobile-dashboards.constants';
import {
  mobileNotFound,
  type MobilePatch,
  type NewMobile,
} from '@/features/mobile/domain/mobile-dashboard-input.utils';
import type {
  IMobileDashboardsRepository,
  PutResult,
  SiteIndex,
} from '@/features/mobile/domain/mobile-dashboards.repository.interface';

/**
 * Mobile dashboards (docs/mobile.md): rows of `mobile_dashboards`. Saving is optimistic like a plan's working copy: `put` carries the `rev` the caller last saw and
 * a stale one is refused with the current dashboard so the client can choose. Deleting is soft for a week (an Undo, or a mistake noticed later). Not part of any
 * plan, so guest links never see them (they only serve one plan's own data).
 */

// A plan that was deleted (soft) no longer counts as linked: the dashboard shows Home Assistant's areas until the plan comes back.
const SELECT_SQL = `
  SELECT m.id, m.name, m.icon, m.columns, p.id AS plan_id, m.ha_connection, m.config, m.rev, m.sort, m.created_at, m.updated_at
  FROM mobile_dashboards m LEFT JOIN dashboards p ON p.id = m.plan_id AND p.deleted_at IS NULL
  WHERE m.deleted_at IS NULL`;

const parseConfig = (text: unknown, name: string, icon: string): MobileConfig => {
  try {
    return cleanMobileConfig(JSON.parse(String(text)), { name, icon });
  } catch {
    return cleanMobileConfig(null, { name, icon }); // a damaged row still opens (one empty tab) instead of breaking the list
  }
};

/** What the `config` column holds for a dashboard. */
const configOf = (d: MobileConfig): MobileConfig => ({
  tabs: d.tabs,
  layout: d.layout,
  style: d.style,
  motion: d.motion,
  accent: d.accent,
  density: d.density,
  view: d.view,
});

// A row saved before tabs existed has `cards` in its config: `cleanMobileConfig` turns them into one tab named after the dashboard (the next save writes tabs).
const asMobile = (r: Row): MobileDashboard => {
  const name = String(r.name);
  const icon = cleanMobileIcon(r.icon);
  return {
    id: Number(r.id),
    name,
    icon,
    columns: cleanColumns(Number(r.columns)),
    planId: r.plan_id == null ? null : Number(r.plan_id),
    haConnection: r.ha_connection == null ? null : String(r.ha_connection),
    ...parseConfig(r.config, name, icon),
    rev: Number(r.rev),
    sort: Number(r.sort),
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  };
};

const findIn = (db: DatabaseSync, id: number): MobileDashboard | null => {
  const r = one(db, `${SELECT_SQL} AND m.id = ?`, id);
  return r ? asMobile(r) : null;
};

const getIn = (db: DatabaseSync, id: number): MobileDashboard => {
  const found = findIn(db, id);
  if (!found) throw mobileNotFound();
  return found;
};

const nextSort = (db: DatabaseSync) =>
  Number(one(db, 'SELECT COALESCE(MAX(sort), 0) + 1 AS n FROM mobile_dashboards')?.n);
const takenNames = (db: DatabaseSync) =>
  all(db, 'SELECT name FROM mobile_dashboards WHERE deleted_at IS NULL').map((r) => String(r.name));

function assertRoom(db: DatabaseSync): void {
  const live = Number(
    one(db, 'SELECT COUNT(*) AS n FROM mobile_dashboards WHERE deleted_at IS NULL')?.n,
  );
  if (live >= MAX_MOBILE)
    throw new HttpError(
      409,
      'too_many',
      `You can keep up to ${MAX_MOBILE} mobile dashboards. Delete one first.`,
    );
}

/** The rooms of a plan's working copy (id and name), for the Rooms card of a template. A plan with no saved copy, or one that cannot be read, has none. */
function roomsOf(db: DatabaseSync, planId: number): TemplateRoom[] {
  try {
    const plan: unknown = JSON.parse(
      String(
        one(db, 'SELECT json FROM plans WHERE dashboard_id = ? AND active = 1', planId)?.json ??
          '{}',
      ),
    );
    if (!isRecord(plan) || !Array.isArray(plan.rooms)) return [];
    return plan.rooms.filter(
      (r): r is TemplateRoom =>
        isRecord(r) && typeof r.id === 'string' && typeof r.name === 'string',
    );
  } catch {
    return [];
  }
}

type NewRow = {
  name: string;
  icon: string;
  columns: number;
  planId: number | null;
  haConnection: string | null;
  config: MobileConfig;
};

const insert = (db: DatabaseSync, v: NewRow, now: number): number =>
  Number(
    run(
      db,
      'INSERT INTO mobile_dashboards (name, icon, columns, plan_id, ha_connection, config, rev, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)',
      v.name,
      v.icon,
      v.columns,
      v.planId,
      v.haConnection,
      JSON.stringify(v.config),
      nextSort(db),
      now,
      now,
    ).lastInsertRowid,
  );

/** Really remove dashboards deleted more than a week ago. Returns how many went. Free of the container so the daily task can run it on the connection it is handed. */
export function purgeMobile(db: DatabaseSync, now = Date.now()): number {
  return Number(
    run(
      db,
      'DELETE FROM mobile_dashboards WHERE deleted_at IS NOT NULL AND deleted_at < ?',
      now - MOBILE_UNDO_WINDOW_MS,
    ).changes,
  );
}

@injectable()
export class MobileDashboardsSqliteRepository implements IMobileDashboardsRepository {
  constructor(
    @inject(DB_TYPES.DatabaseService) private readonly database: IDatabaseService,
    @inject(PLANS_TYPES.DashboardsRepository) private readonly plans: IDashboardsRepository,
  ) {}

  list(scope: DbScope): MobileSummary[] {
    return all(this.database.open(scope), `${SELECT_SQL} ORDER BY m.sort, m.id`).map((r) => {
      const d = asMobile(r);
      return {
        id: d.id,
        name: d.name,
        icon: d.icon,
        sort: d.sort,
        rev: d.rev,
        updatedAt: d.updatedAt,
        cards: allCards(d).length,
      };
    });
  }

  find(scope: DbScope, id: number): MobileDashboard | null {
    return findIn(this.database.open(scope), id);
  }

  get(scope: DbScope, id: number): MobileDashboard {
    return getIn(this.database.open(scope), id);
  }

  siteIndex(scope: DbScope, version: string): SiteIndex {
    const plans = this.plans.list(scope);
    return {
      app: 'doshy',
      version,
      mobile: this.list(scope).map(({ id, name, icon }) => ({ id, name, icon })),
      plans: plans.dashboards.map((d) => ({ id: d.id, name: d.name, icon: d.icon || 'house' })),
      defaultPlanId: plans.defaultId,
    };
  }

  create(scope: DbScope, input: NewMobile, now = Date.now()): MobileDashboard {
    const db = this.database.open(scope);
    return tx(db, () => {
      assertRoom(db);
      if (input.planId !== null) this.plans.require(scope, input.planId);
      if (input.haConnection) requireHome(db, input.haConnection);
      const start = buildTemplate(
        input.template,
        input.planId === null ? [] : roomsOf(db, input.planId),
      );
      const name = input.name ?? freeName(start.name, takenNames(db));
      const id = insert(
        db,
        {
          name,
          icon: start.icon,
          columns: start.columns,
          planId: input.planId,
          haConnection: input.haConnection,
          config: {
            tabs: start.tabs,
            layout: start.layout,
            style: start.style,
            motion: start.motion,
            accent: start.accent,
            density: 'comfortable',
            view: start.view,
          },
        },
        now,
      );
      return getIn(db, id);
    });
  }

  duplicate(scope: DbScope, id: number, now = Date.now()): MobileDashboard {
    const db = this.database.open(scope);
    return tx(db, () => {
      assertRoom(db);
      const from = getIn(db, id);
      const name = freeName(`${from.name.slice(0, MAX_NAME - 5)} copy`, takenNames(db));
      const copy = insert(
        db,
        {
          name,
          icon: from.icon,
          columns: from.columns,
          planId: from.planId,
          haConnection: from.haConnection,
          config: configOf(from),
        },
        now,
      );
      return getIn(db, copy);
    });
  }

  put(
    scope: DbScope,
    id: number,
    baseRev: number,
    patch: MobilePatch,
    now = Date.now(),
  ): PutResult {
    const db = this.database.open(scope);
    return tx(db, () => {
      const cur = getIn(db, id);
      if (cur.rev !== baseRev) return { ok: false, server: cur };
      if (patch.planId) this.plans.require(scope, patch.planId);
      if (patch.haConnection) requireHome(db, patch.haConnection);
      const next = { ...cur, ...patch };
      if (patch.tabs) next.tabs = withoutEmbed(patch.tabs, id); // a dashboard never shows itself
      const fields = (d: MobileDashboard) =>
        JSON.stringify([d.name, d.icon, d.columns, d.planId, d.haConnection, configOf(d)]);
      if (fields(next) === fields(cur)) return { ok: true, dashboard: cur, changed: false };
      run(
        db,
        'UPDATE mobile_dashboards SET name = ?, icon = ?, columns = ?, plan_id = ?, ha_connection = ?, config = ?, rev = rev + 1, updated_at = ? WHERE id = ?',
        next.name,
        next.icon,
        next.columns,
        next.planId,
        next.haConnection,
        JSON.stringify(configOf(next)),
        now,
        id,
      );
      return { ok: true, dashboard: getIn(db, id), changed: true };
    });
  }

  softDelete(scope: DbScope, id: number, now = Date.now()): void {
    const db = this.database.open(scope);
    tx(db, () => {
      getIn(db, id);
      run(db, 'UPDATE mobile_dashboards SET deleted_at = ? WHERE id = ?', now, id);
    });
  }

  undelete(scope: DbScope, id: number, now = Date.now()): MobileDashboard {
    const db = this.database.open(scope);
    return tx(db, () => {
      const r = one(db, 'SELECT deleted_at FROM mobile_dashboards WHERE id = ?', id);
      if (!r) throw mobileNotFound();
      if (r.deleted_at == null) return getIn(db, id);
      if (now - Number(r.deleted_at) > MOBILE_UNDO_WINDOW_MS)
        throw new HttpError(410, 'gone', 'That dashboard was deleted too long ago to bring back.');
      assertRoom(db);
      run(
        db,
        'UPDATE mobile_dashboards SET deleted_at = NULL, sort = ?, updated_at = ? WHERE id = ?',
        nextSort(db),
        now,
        id,
      );
      return getIn(db, id);
    });
  }

  purgeExpired(scope: DbScope, now = Date.now()): number {
    return purgeMobile(this.database.open(scope), now);
  }

  setOrder(scope: DbScope, ids: number[]): void {
    const db = this.database.open(scope);
    tx(db, () => {
      const live = all(
        db,
        'SELECT id FROM mobile_dashboards WHERE deleted_at IS NULL ORDER BY sort, id',
      ).map((r) => Number(r.id));
      const first = [...new Set(ids)].filter((id) => live.includes(id));
      [...first, ...live.filter((id) => !first.includes(id))].forEach((id, i) =>
        run(db, 'UPDATE mobile_dashboards SET sort = ? WHERE id = ?', i, id),
      );
    });
  }
}
