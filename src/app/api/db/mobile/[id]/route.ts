import { api, readJson, reply } from "@/core/services/http/http.utils";
import { MAX_MOBILE_BODY, getMobile, parseMobileId, parseMobilePatch, putMobile, requireConfirm, softDeleteMobile } from "@/lib/db/mobile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** `{ dashboard }` with its cards; 404 when it does not exist (any more). */
export function GET(req: Request, ctx: Ctx) {
  return api(req, {}, async (db) => reply({ dashboard: getMobile(db, parseMobileId((await ctx.params).id)) }));
}

/**
 * Body `{ baseRev, name?, icon?, columns?, planId?, haConnection?, accent?, density?, cards? }`. `baseRev` is the `rev` the caller last saw. 200 `{ dashboard }` (the revision only
 * moves when something changed); 409 `{ error, code: "conflict", server: dashboard }` when someone saved in between (nothing is written).
 */
export function PUT(req: Request, ctx: Ctx) {
  return api(req, { write: true }, async (db) => {
    const id = parseMobileId((await ctx.params).id);
    const { baseRev, patch } = parseMobilePatch(await readJson(req, MAX_MOBILE_BODY));
    const r = putMobile(db, id, baseRev, patch);
    if (r.ok) return reply({ dashboard: r.dashboard });
    return reply({ error: "Someone saved a newer version of this dashboard first.", code: "conflict", server: r.server }, 409);
  });
}

/** Body `{ confirm: true }`. Deleted for 7 days (`POST .../undelete` brings it back): `{ ok: true, undoId }`. */
export function DELETE(req: Request, ctx: Ctx) {
  return api(req, { write: true }, async (db) => {
    const id = parseMobileId((await ctx.params).id);
    requireConfirm(await readJson(req, 1024));
    softDeleteMobile(db, id);
    return reply({ ok: true, undoId: id });
  });
}
