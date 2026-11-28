import { api, reply } from "@/core/services/http/http.utils";
import { duplicateMobile, parseMobileId } from "@/lib/db/mobile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A copy ("<name> copy") with the same cards and look, at the end of the list. 201 `{ dashboard }`. */
export function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return api(req, { write: true }, async (db) => reply({ dashboard: duplicateMobile(db, parseMobileId((await ctx.params).id)) }, 201));
}
