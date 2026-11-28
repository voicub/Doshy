import { ApiError, ConflictError, asJson, request, sendJson } from "./dbApi.ts";
import type { MobilePatch } from "./db/mobile";
import { cleanMobileDashboard, cleanMobileIcon, cleanMobileName, type MobileDashboard, type MobileSummary } from "./mobile.ts";

export type { MobilePatch, MobileDashboard, MobileSummary };

/** Typed calls to /api/db/mobile (docs/mobile.md). Errors are dbApi's: `NetError` (try again later), `ApiError` (the server said no), and here `MobileConflict`. */

/** Another device saved first. `current` is its copy; nothing was written. */
export class MobileConflict extends ApiError {
  current: MobileDashboard;
  constructor(current: MobileDashboard) {
    super(409, "conflict", "Someone saved a newer version of this dashboard first.");
    this.current = current;
  }
}

const URL_BASE = "/api/db/mobile";
const one = async (path: string, init?: RequestInit) => cleanMobileDashboard((await asJson<{ dashboard: unknown }>(path, init)).dashboard);

/** The page that shows dashboard `id` (add `?embed=1` for Home Assistant's sidebar). */
export const mobilePath = (id: number) => `/m/${id}`;

export const fetchMobileList = async (): Promise<MobileSummary[]> =>
  (await asJson<{ dashboards: MobileSummary[] }>(URL_BASE)).dashboards.map((s) => ({ ...s, name: cleanMobileName(s.name) || "Mobile", icon: cleanMobileIcon(s.icon) }));
/** One dashboard with its cards; a missing one is an `ApiError` 404. */
export const fetchMobile = (id: number) => one(`${URL_BASE}/${id}`);

export type NewMobileBody = { name?: string; template?: "blank" | "overview" | "lights" | "rooms" | "climate" | "security" | "sensors-table"; planId?: number | null; haConnection?: string | null };

export const createMobile = (body: NewMobileBody) => one(URL_BASE, sendJson("POST", body));

/** Save changes made on top of revision `baseRev`. A stale revision throws `MobileConflict` carrying the server's copy; nothing is written then. */
export async function saveMobile(id: number, baseRev: number, patch: MobilePatch, keepalive?: boolean): Promise<MobileDashboard> {
  try {
    return await one(`${URL_BASE}/${id}`, sendJson("PUT", { baseRev, ...patch }, keepalive));
  } catch (e) {
    if (e instanceof ConflictError) throw new MobileConflict(cleanMobileDashboard(e.server));
    throw e;
  }
}

/** Soft delete: `undeleteMobile(id)` brings it back for a week. */
export const deleteMobile = (id: number) => request(`${URL_BASE}/${id}`, sendJson("DELETE", { confirm: true })).then(() => ({ undoId: id }));
export const undeleteMobile = (id: number) => one(`${URL_BASE}/${id}/undelete`, { method: "POST" });
export const duplicateMobile = (id: number) => one(`${URL_BASE}/${id}/duplicate`, { method: "POST" });
export const setMobileOrder = (ids: number[]) => request(`${URL_BASE}/order`, sendJson("PUT", { ids })).then(() => undefined);
