import type { DatabaseSync } from "node:sqlite";
import { isRecord } from "@/core/utils/guards.utils";
import { MAX_NAME, freeName } from "@/lib/planIdentity";
import {
  MAX_MOBILE,
  allCards,
  cleanView,
  cleanAccent,
  cleanColumns,
  cleanDensity,
  cleanLayout,
  cleanMobileConfig,
  cleanMobileIcon,
  cleanMobileName,
  cleanMobileStyle,
  cleanMobileTabs,
  cleanMotion,
  type MobileConfig,
  type MobileDashboard,
  type MobileSummary,
} from "@/lib/mobile";
import { withoutEmbed } from "@/lib/mobileTabs";
import { MOBILE_TEMPLATES, buildTemplate, isTemplateId, type MobileTemplateId, type TemplateRoom } from "@/lib/mobileTemplates";
import { isHomeId, requireHome } from "@/core/services/home-assistant/ha-connections.utils";
import { listDashboards, requireDashboard } from "./dashboards";
import { HttpError } from "@/core/services/http/http.errors";
import { all, one, run, tx, type Row } from "@/core/services/db/sql.utils";
import { badRequest, isCount } from "@/core/services/db/validate.utils";

/**
 * Mobile dashboards (docs/mobile.md): rows of `mobile_dashboards`. Saving is optimistic like a plan's working copy: `PUT` carries the `rev` the caller last saw and
 * a stale one is refused with the current dashboard so the client can choose. Deleting is soft for a week (an Undo, or a mistake noticed later). Not part of any
 * plan, so guest links never see them (they only serve one plan's own data).
 */

export const MOBILE_UNDO_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
/** The biggest request body (a dashboard of 12 tabs and 120 cards with their entity lists fits with room to spare). */
export const MAX_MOBILE_BODY = 512 * 1024;

const notHere = () => new HttpError(404, "not_found", "That mobile dashboard does not exist (any more).");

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
const configOf = (d: MobileConfig): MobileConfig => ({ tabs: d.tabs, layout: d.layout, style: d.style, motion: d.motion, accent: d.accent, density: d.density, view: d.view });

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

/** The dashboard, or null when it does not exist (any more): for pages that answer 404 themselves. */
export function findMobile(db: DatabaseSync, id: number): MobileDashboard | null {
  const r = one(db, `${SELECT_SQL} AND m.id = ?`, id);
  return r ? asMobile(r) : null;
}

/** `<id>` from a URL: digits only, else 404 (it can never name a dashboard). */
export function parseMobileId(raw: string): number {
  if (!/^[1-9]\d{0,9}$/.test(raw)) throw notHere();
  return Number(raw);
}

/** Every mobile dashboard that is not deleted, in the owner's order, without the cards (only how many there are in all tabs). */
export function listMobile(db: DatabaseSync): MobileSummary[] {
  return all(db, `${SELECT_SQL} ORDER BY m.sort, m.id`).map((r) => {
    const d = asMobile(r);
    return { id: d.id, name: d.name, icon: d.icon, sort: d.sort, rev: d.rev, updatedAt: d.updatedAt, cards: allCards(d).length };
  });
}

export function getMobile(db: DatabaseSync, id: number): MobileDashboard {
  const r = one(db, `${SELECT_SQL} AND m.id = ?`, id);
  if (!r) throw notHere();
  return asMobile(r);
}

/** What Home Assistant's integration may learn (docs/home-assistant.md): names and icons only, never cards, entities or secrets. */
export function siteIndex(db: DatabaseSync, version: string) {
  const plans = listDashboards(db);
  return {
    app: "doshy" as const,
    version,
    mobile: listMobile(db).map(({ id, name, icon }) => ({ id, name, icon })),
    plans: plans.dashboards.map((d) => ({ id: d.id, name: d.name, icon: d.icon || "house" })),
    defaultPlanId: plans.defaultId,
  };
}

// ---- request bodies ---------------------------------------------------------------------------------------------------------------------

const asHome = (raw: unknown): string | null => {
  if (raw === null || raw === "" || raw === "main") return null;
  if (!isHomeId(raw)) throw badRequest("That home is not set up (any more).");
  return raw;
};
const asPlan = (raw: unknown): number | null => {
  if (raw === null) return null;
  if (!isCount(raw, Number.MAX_SAFE_INTEGER) || raw < 1) throw badRequest("Say which plan to link, or none.");
  return raw;
};
const asName = (raw: unknown): string => {
  const name = cleanMobileName(raw);
  if (!name) throw badRequest("Give the dashboard a name.");
  return name;
};

export type NewMobile = { name?: string; template: MobileTemplateId; planId: number | null; haConnection: string | null };

/** POST body `{ name?, template?, planId?, haConnection? }`. */
export function parseMobileCreate(body: unknown): NewMobile {
  if (!isRecord(body)) throw badRequest("Expected an object.");
  if (body.template !== undefined && !isTemplateId(body.template)) throw badRequest(`Pick a start: ${MOBILE_TEMPLATES.map((t) => t.id).join(", ")}.`);
  return {
    ...(body.name !== undefined ? { name: asName(body.name) } : {}),
    template: isTemplateId(body.template) ? body.template : "blank",
    planId: body.planId === undefined ? null : asPlan(body.planId),
    haConnection: body.haConnection === undefined ? null : asHome(body.haConnection),
  };
}

export type MobilePatch = {
  name?: string;
  icon?: string;
  columns?: 1 | 2 | 3 | 4;
  planId?: number | null;
  haConnection?: string | null;
  accent?: MobileConfig["accent"];
  view?: MobileConfig["view"];
  density?: MobileConfig["density"];
  tabs?: MobileConfig["tabs"];
  layout?: MobileConfig["layout"];
  style?: MobileConfig["style"];
  motion?: MobileConfig["motion"];
};

/** PUT body `{ baseRev, name?, icon?, columns?, planId?, haConnection?, accent?, density?, view?, tabs?, layout?, style?, motion? }`. Wrong shapes are refused; `tabs` is cleaned (unknown kinds dropped, lists bounded, at least one tab). */
export function parseMobilePatch(body: unknown): { baseRev: number; patch: MobilePatch } {
  if (!isRecord(body) || !isCount(body.baseRev, Number.MAX_SAFE_INTEGER)) throw badRequest("Send the revision you last saw (baseRev).");
  const patch: MobilePatch = {};
  if (body.name !== undefined) patch.name = asName(body.name);
  if (body.icon !== undefined) {
    if (typeof body.icon !== "string" || cleanMobileIcon(body.icon) !== body.icon) throw badRequest("That icon is not allowed.");
    patch.icon = body.icon;
  }
  if (body.columns !== undefined) {
    if (cleanColumns(body.columns) !== body.columns) throw badRequest("Columns are 1 to 4.");
    patch.columns = cleanColumns(body.columns);
  }
  if (body.planId !== undefined) patch.planId = asPlan(body.planId);
  if (body.haConnection !== undefined) patch.haConnection = asHome(body.haConnection);
  if (body.accent !== undefined) {
    if (cleanAccent(body.accent) !== body.accent) throw badRequest("That accent is not one of the choices.");
    patch.accent = cleanAccent(body.accent);
  }
  if (body.view !== undefined) {
    if (cleanView(body.view) !== body.view) throw badRequest("View is cards, table or both.");
    patch.view = cleanView(body.view);
  }
  if (body.density !== undefined) {
    if (cleanDensity(body.density) !== body.density) throw badRequest("Density is comfortable or compact.");
    patch.density = cleanDensity(body.density);
  }
  if (body.tabs !== undefined) {
    if (!Array.isArray(body.tabs)) throw badRequest("Tabs must be a list.");
    const tabs = cleanMobileTabs(body.tabs);
    if (!tabs.length) throw badRequest("A dashboard needs at least one tab.");
    patch.tabs = tabs;
  }
  if (body.layout !== undefined) {
    if (cleanLayout(body.layout) !== body.layout) throw badRequest("Layout is tabs or split.");
    patch.layout = cleanLayout(body.layout);
  }
  if (body.motion !== undefined) {
    if (cleanMotion(body.motion) !== body.motion) throw badRequest("Motion is full, calm or off.");
    patch.motion = cleanMotion(body.motion);
  }
  if (body.style !== undefined) {
    if (typeof body.style !== "object" || body.style === null || Array.isArray(body.style)) throw badRequest("Style must be an object.");
    patch.style = cleanMobileStyle(body.style);
  }
  return { baseRev: body.baseRev, patch };
}

/** DELETE body `{ confirm: true }`: a delete is never a stray request. */
export function requireConfirm(body: unknown): void {
  if (!isRecord(body) || body.confirm !== true) throw badRequest("Confirm the delete.");
}

// ---- writing ----------------------------------------------------------------------------------------------------------------------------

const nextSort = (db: DatabaseSync) => Number(one(db, "SELECT COALESCE(MAX(sort), 0) + 1 AS n FROM mobile_dashboards")?.n);
const takenNames = (db: DatabaseSync) => all(db, "SELECT name FROM mobile_dashboards WHERE deleted_at IS NULL").map((r) => String(r.name));

function assertRoom(db: DatabaseSync): void {
  if (Number(one(db, "SELECT COUNT(*) AS n FROM mobile_dashboards WHERE deleted_at IS NULL")?.n) >= MAX_MOBILE) throw new HttpError(409, "too_many", `You can keep up to ${MAX_MOBILE} mobile dashboards. Delete one first.`);
}

/** The rooms of a plan's working copy (id and name), for the Rooms card of a template. A plan with no saved copy, or one that cannot be read, has none. */
function roomsOf(db: DatabaseSync, planId: number): TemplateRoom[] {
  try {
    const plan: unknown = JSON.parse(String(one(db, "SELECT json FROM plans WHERE dashboard_id = ? AND active = 1", planId)?.json ?? "{}"));
    if (!isRecord(plan) || !Array.isArray(plan.rooms)) return [];
    return plan.rooms.filter((r): r is TemplateRoom => isRecord(r) && typeof r.id === "string" && typeof r.name === "string");
  } catch {
    return [];
  }
}

const insert = (db: DatabaseSync, v: { name: string; icon: string; columns: number; planId: number | null; haConnection: string | null; config: MobileConfig }, now: number): number =>
  Number(
    run(
      db,
      "INSERT INTO mobile_dashboards (name, icon, columns, plan_id, ha_connection, config, rev, sort, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)",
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

/** A new dashboard from a template (rev 1). An omitted name becomes the template's, made unique. */
export function createMobile(db: DatabaseSync, input: NewMobile, now = Date.now()): MobileDashboard {
  return tx(db, () => {
    assertRoom(db);
    if (input.planId !== null) requireDashboard(db, input.planId);
    if (input.haConnection) requireHome(db, input.haConnection);
    const start = buildTemplate(input.template, input.planId === null ? [] : roomsOf(db, input.planId));
    const name = input.name ?? freeName(start.name, takenNames(db));
    const id = insert(db, { name, icon: start.icon, columns: start.columns, planId: input.planId, haConnection: input.haConnection, config: { tabs: start.tabs, layout: start.layout, style: start.style, motion: start.motion, accent: start.accent, density: "comfortable", view: start.view } }, now);
    return getMobile(db, id);
  });
}

/** A copy with the same cards and look ("<name> copy", made unique), at the end of the list. */
export function duplicateMobile(db: DatabaseSync, id: number, now = Date.now()): MobileDashboard {
  return tx(db, () => {
    assertRoom(db);
    const from = getMobile(db, id);
    const name = freeName(`${from.name.slice(0, MAX_NAME - 5)} copy`, takenNames(db));
    const copy = insert(db, { name, icon: from.icon, columns: from.columns, planId: from.planId, haConnection: from.haConnection, config: configOf(from) }, now);
    return getMobile(db, copy);
  });
}

export type PutResult = { ok: true; dashboard: MobileDashboard; changed: boolean } | { ok: false; server: MobileDashboard };

/**
 * Save changes if the caller saw the latest revision (`baseRev`); otherwise nothing is written and the server's copy comes back. A save that changes nothing
 * keeps the revision (and `updatedAt`), so two devices that open the same dashboard never fight. 404 when it was deleted meanwhile.
 */
export function putMobile(db: DatabaseSync, id: number, baseRev: number, patch: MobilePatch, now = Date.now()): PutResult {
  return tx(db, () => {
    const cur = getMobile(db, id);
    if (cur.rev !== baseRev) return { ok: false, server: cur };
    if (patch.planId) requireDashboard(db, patch.planId);
    if (patch.haConnection) requireHome(db, patch.haConnection);
    const next = { ...cur, ...patch };
    if (patch.tabs) next.tabs = withoutEmbed(patch.tabs, id); // a dashboard never shows itself
    const fields = (d: MobileDashboard) => JSON.stringify([d.name, d.icon, d.columns, d.planId, d.haConnection, configOf(d)]);
    if (fields(next) === fields(cur)) return { ok: true, dashboard: cur, changed: false };
    run(
      db,
      "UPDATE mobile_dashboards SET name = ?, icon = ?, columns = ?, plan_id = ?, ha_connection = ?, config = ?, rev = rev + 1, updated_at = ? WHERE id = ?",
      next.name,
      next.icon,
      next.columns,
      next.planId,
      next.haConnection,
      JSON.stringify(configOf(next)),
      now,
      id,
    );
    return { ok: true, dashboard: getMobile(db, id), changed: true };
  });
}

/** Hide a dashboard for a week (see `undeleteMobile`). */
export function softDeleteMobile(db: DatabaseSync, id: number, now = Date.now()): void {
  tx(db, () => {
    getMobile(db, id);
    run(db, "UPDATE mobile_dashboards SET deleted_at = ? WHERE id = ?", now, id);
  });
}

/** Bring a deleted dashboard back (within the undo window). One that is already back is fine. */
export function undeleteMobile(db: DatabaseSync, id: number, now = Date.now()): MobileDashboard {
  return tx(db, () => {
    const r = one(db, "SELECT deleted_at FROM mobile_dashboards WHERE id = ?", id);
    if (!r) throw notHere();
    if (r.deleted_at == null) return getMobile(db, id);
    if (now - Number(r.deleted_at) > MOBILE_UNDO_WINDOW_MS) throw new HttpError(410, "gone", "That dashboard was deleted too long ago to bring back.");
    assertRoom(db);
    run(db, "UPDATE mobile_dashboards SET deleted_at = NULL, sort = ?, updated_at = ? WHERE id = ?", nextSort(db), now, id);
    return getMobile(db, id);
  });
}

/** Really remove dashboards deleted more than a week ago. Returns how many went. */
export function purgeMobile(db: DatabaseSync, now = Date.now()): number {
  return Number(run(db, "DELETE FROM mobile_dashboards WHERE deleted_at IS NOT NULL AND deleted_at < ?", now - MOBILE_UNDO_WINDOW_MS).changes);
}

/** The dashboards listed in `ids` come first in that order, the others follow in their current order. Ids that are not dashboards are ignored. */
export function setMobileOrder(db: DatabaseSync, ids: number[]): void {
  tx(db, () => {
    const live = all(db, "SELECT id FROM mobile_dashboards WHERE deleted_at IS NULL ORDER BY sort, id").map((r) => Number(r.id));
    const first = [...new Set(ids)].filter((id) => live.includes(id));
    [...first, ...live.filter((id) => !first.includes(id))].forEach((id, i) => run(db, "UPDATE mobile_dashboards SET sort = ? WHERE id = ?", i, id));
  });
}
