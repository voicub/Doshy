import { api, reply } from "@/core/services/http/http.utils";
import { parseMobileId, undeleteMobile } from "@/lib/db/mobile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Bring a deleted dashboard back (within 7 days of deleting it). `{ dashboard }`; 410 `gone` when it was deleted longer ago. */
export function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return api(req, { write: true }, async (db) => reply({ dashboard: undeleteMobile(db, parseMobileId((await ctx.params).id)) }));
}
