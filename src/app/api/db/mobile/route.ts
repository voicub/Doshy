import { api, readJson, reply } from "@/core/services/http/http.utils";
import { MAX_MOBILE_BODY, createMobile, listMobile, parseMobileCreate } from "@/lib/db/mobile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every mobile dashboard in the owner's order, without its cards: `{ dashboards: [{ id, name, icon, sort, rev, updatedAt, cards }] }`. */
export function GET(req: Request) {
  return api(req, {}, (db) => reply({ dashboards: listMobile(db) }));
}

/**
 * Create one: `{ name?, template?: 'blank'|'overview'|'lights'|'rooms'|'climate'|'security', planId?, haConnection? }`. 201 `{ dashboard }`; 409 `too_many` (24).
 * `planId` links a plan (its rooms fill the Rooms card); without a name the template's is used, made unique.
 */
export function POST(req: Request) {
  return api(req, { write: true }, async (db) => reply({ dashboard: createMobile(db, parseMobileCreate(await readJson(req, MAX_MOBILE_BODY))) }, 201));
}
