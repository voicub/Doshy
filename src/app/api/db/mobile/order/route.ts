import { parseOrderBody } from "@/lib/db/dashboards";
import { api, readJson, reply } from "@/core/services/http/http.utils";
import { setMobileOrder } from "@/lib/db/mobile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The order to show the dashboards in. Body `{ ids }`: those first, in that order; any dashboard not listed follows. */
export function PUT(req: Request) {
  return api(req, { write: true }, async (db) => {
    setMobileOrder(db, parseOrderBody(await readJson(req, 4096)));
    return reply({ ok: true });
  });
}
