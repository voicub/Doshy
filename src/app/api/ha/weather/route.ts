import { wsCommand } from "@/lib/haNotify";
import { HaWebSocket, allowHome, haFailure, haFor, resolveHa } from "@/core/services/home-assistant/ha-server.utils";
import { forecastCache, readForecast } from "@/lib/server/weatherForecast";
import { parseForecastQuery } from "@/lib/weatherForecast";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cache = forecastCache();
const FAILURE = "Home Assistant could not read the forecast";

/** `?entity=weather.home&type=daily|hourly|twice_daily` (default daily): that entity's forecast, read-only, cached 10 min (hourly 5). Shape and limits: docs/weather.md. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const query = parseForecastQuery(q.get("entity"), q.get("type"));
  if (!query.ok) return Response.json({ error: query.error }, { status: 400 });
  try {
    const home = resolveHa(req);
    const ask = async (command: Record<string, unknown>) => {
      await allowHome(home);
      return wsCommand(home.baseUrl, home.token, HaWebSocket, command, FAILURE, 10_000);
    };
    return Response.json(await cache.get(home.id, query.entity, query.type, () => readForecast(haFor(home), ask, query.entity, query.type)));
  } catch (e) {
    return haFailure(e);
  }
}
