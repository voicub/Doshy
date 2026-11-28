import { mapRoute } from "@/lib/server/haMapRoute";
import { createZone, deleteZone, listZones, updateZone } from "@/lib/server/haZones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Home Assistant zones for the Map (docs/map.md): GET lists, POST creates, PUT changes the given fields, DELETE needs `confirm: true`. Admin token needed to edit. */
export const GET = (req: Request) => mapRoute(req, false, (deps) => listZones(deps));
export const POST = (req: Request) => mapRoute(req, true, createZone);
export const PUT = (req: Request) => mapRoute(req, true, updateZone);
export const DELETE = (req: Request) => mapRoute(req, true, deleteZone);
