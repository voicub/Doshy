// The shared body of src/app/api/ha/zones and src/app/api/ha/persons: same-origin + rate limit, bounded JSON body, the home's socket and states, plain-sentence errors.
import { HttpError } from "@/core/services/http/http.errors";
import { refuse } from "@/core/services/http/http.utils";
import { errorMessage } from "@/core/utils/guards.utils";
import { wsCommand } from "@/lib/haNotify";
import { HaWebSocket, allowHome, haFailure, haFor, resolveHa, type HaHome } from "@/core/services/home-assistant/ha-server.utils";
import type { HaState } from "@/lib/mapZones";
import { MapError, UNREACHABLE, type MapDeps } from "./haMapShared";

const MAX_BODY = 8192;
const noStore = { "cache-control": "no-store" };

function depsFor(home: HaHome): MapDeps {
  const fetchHa = haFor(home);
  return {
    run: (command) => wsCommand(home.baseUrl, home.token, HaWebSocket, command, "Home Assistant did not accept the command"),
    states: async () => {
      const res = await fetchHa("states");
      if (!res.ok) throw new MapError(502, UNREACHABLE);
      const list: unknown = await res.json();
      return Array.isArray(list) ? (list as HaState[]) : [];
    },
  };
}

async function readBody(req: Request): Promise<unknown> {
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) throw new MapError(415, "Send JSON.");
  const text = await req.text().catch(() => "");
  if (text.length > MAX_BODY) throw new MapError(413, "That request is too large.");
  try {
    return JSON.parse(text);
  } catch {
    throw new MapError(400, "Send valid JSON.");
  }
}

/** Runs `handler` for this request's home. `write` requests (POST/PUT/DELETE) are rate limited and carry a JSON body; GETs are read-only. */
export async function mapRoute(req: Request, write: boolean, handler: (deps: MapDeps, body: unknown) => Promise<unknown>): Promise<Response> {
  const refused = refuse(req, write ? "write" : undefined);
  if (refused) return refused;
  try {
    const body = write ? await readBody(req) : null;
    const home = resolveHa(req);
    await allowHome(home);
    return Response.json(await handler(depsFor(home), body), { headers: noStore });
  } catch (e) {
    if (e instanceof MapError) return Response.json({ error: e.message }, { status: e.status, headers: noStore });
    if (e instanceof HttpError) return haFailure(e);
    console.error("map zones/persons:", errorMessage(e));
    return Response.json({ error: UNREACHABLE }, { status: 502, headers: noStore });
  }
}
