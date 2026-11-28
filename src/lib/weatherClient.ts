// The browser side of GET /api/ha/weather (the weather card's forecast). It never polls: a card asks when it is shown and when the user asks again.
import { isRecord } from "@/core/utils/guards.utils";
import { currentHome, haFetch } from "./haHome";
import { within } from "@/core/utils/request-timeout.utils";
import { parseForecastWire, type Forecast, type ForecastType } from "./weatherForecast";

export type { Forecast, ForecastRow, ForecastType, WeatherCondition } from "./weatherForecast";
export { WEATHER_CONDITIONS } from "./weatherForecast";

const CACHE_MS = 5 * 60_000; // the server keeps it 5 to 10 minutes; asking again sooner only costs a round trip
const MAX_CACHED = 24;
const TIMEOUT_MS = 20_000; // Home Assistant may need a few seconds to ask its weather source
const cache = new Map<string, { at: number; value: Forecast }>();

/** The forecast of a weather entity (`weather.home`) of the home on screen. `type` defaults to daily. Rejects with a plain sentence; an entity without that forecast resolves with `forecast: []` and `error`. */
export async function fetchForecast(entity: string, type: ForecastType = "daily", signal?: AbortSignal): Promise<Forecast> {
  const key = `${currentHome() ?? "main"}\n${entity}\n${type}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  let res: Response;
  try {
    res = await haFetch(`/api/ha/weather?${new URLSearchParams({ entity, type })}`, { cache: "no-store", signal: within(TIMEOUT_MS, signal) });
  } catch (e) {
    if (signal?.aborted) throw e; // the caller left: not a failure to show
    throw new Error("Could not reach the dashboard server for the forecast.");
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new Error(isRecord(body) && typeof body.error === "string" ? body.error : `The forecast request failed (HTTP ${res.status}).`);
  const value = parseForecastWire(body);
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value as string); // oldest first
  cache.delete(key);
  cache.set(key, { at: Date.now(), value });
  return value;
}
