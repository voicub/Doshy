import { mapRoute } from "@/lib/server/haMapRoute";
import { createPerson, deletePerson, listPersons, updatePerson } from "@/lib/server/haPersons";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Home Assistant persons for the Map (docs/map.md): GET lists, POST creates, PUT changes the given fields, DELETE needs `confirm: true`. Admin token needed to edit. */
export const GET = (req: Request) => mapRoute(req, false, (deps) => listPersons(deps));
export const POST = (req: Request) => mapRoute(req, true, createPerson);
export const PUT = (req: Request) => mapRoute(req, true, updatePerson);
export const DELETE = (req: Request) => mapRoute(req, true, deletePerson);
