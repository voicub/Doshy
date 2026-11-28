import { api, reply } from "@/core/services/http/http.utils";
import { siteIndex } from "@/lib/db/mobile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * What Home Assistant's integration may learn about this Doshy (docs/home-assistant.md): `{ app: "doshy", version, mobile: [{ id, name, icon }], plans: [{ id, name, icon }], defaultPlanId }`.
 * Names and icons only: no cards, entities, states or secrets. It is a server-to-server read (no Origin header, which is fine); a browser on another site is still refused.
 */
export function GET(req: Request) {
  return api(req, {}, (db) => reply(siteIndex(db, process.env.NEXT_PUBLIC_DOSHY_VERSION ?? "")));
}
