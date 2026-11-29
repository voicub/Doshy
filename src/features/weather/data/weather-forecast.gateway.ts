// Asks Home Assistant for one weather entity's forecast. Read-only: the only service this file ever sends is weather.get_forecasts, which returns data and changes nothing.
// `fetchHa` is `haFor(home)` in production and a fake in tests; `ask` is a WebSocket command in production (the fallback) and a fake in tests.
import { inject, injectable } from "inversify";
import { HttpError } from "@/core/services/http/http.errors";
import { isRecord } from "@/core/utils/guards.utils";
import { forecastTtlMs, forecastUnit, noForecastMessage, shapeForecast, supportsForecast, type Forecast, type ForecastType } from "@/features/weather/domain/weather-forecast.model";
import type { HaFetch } from "@/core/services/home-assistant/ha-call.utils";
import { ttlCache, type TtlCache } from "@/core/utils/ttl-cache.utils";
import { HA_TYPES } from "@/core/services/home-assistant/ha.types";
import type { HaHome, IHomeAssistantService } from "@/core/services/home-assistant/home-assistant.service.interface";
import { HaWebSocket, allowHome } from "@/core/services/home-assistant/ha-server.utils";
import type { IWeatherGateway } from "@/features/weather/domain/weather.gateway.interface";
import { wsCommand } from "@/core/services/home-assistant/ha-ws-command.utils";

/** Sends one command over Home Assistant's WebSocket API and resolves with its `result` (src/core/services/home-assistant/ha-ws-command.utils.ts `wsCommand`). A failed command rejects with `haCode`. */
export type AskHa = (command: Record<string, unknown>) => Promise<unknown>;

// Home Assistant's code for "this entity does not support that forecast type" (a ServiceValidationError raised by the weather entity).
const UNSUPPORTED_CODE = "service_validation_error";

/** The part of a get_forecasts answer that belongs to `entity`: REST wraps it in `service_response`, the WebSocket in `response`. Undefined when it is not there. */
function entityPart(answer: unknown, wrapper: "service_response" | "response", entity: string): unknown {
  const all = isRecord(answer) ? answer[wrapper] : undefined;
  return isRecord(all) ? all[entity] : undefined;
}

/**
 * The forecast of `entity` (already validated by parseForecastQuery) as the route answers it. Throws HttpError 404 for an entity Home Assistant does not have, a plain Error when it cannot be asked.
 * REST first (`POST /api/services/weather/get_forecasts?return_response`); if Home Assistant rejects that, the same service over the WebSocket, which also gives a code for "no such forecast".
 */
export async function readForecast(fetchHa: HaFetch, ask: AskHa, entity: string, type: ForecastType): Promise<Forecast> {
  const stateRes = await fetchHa(`states/${entity}`); // entity matched WEATHER_ENTITY, so it cannot climb out of the path
  if (stateRes.status === 404) throw new HttpError(404, "no_entity", `Home Assistant has no ${entity}.`);
  if (!stateRes.ok) throw new Error(`Home Assistant HTTP ${stateRes.status}`);
  const state: unknown = await stateRes.json();
  const attributes = isRecord(state) ? state.attributes : undefined;
  const unit = forecastUnit(attributes);
  const none: Forecast = { forecast: [], unit, error: noForecastMessage(type) };
  if (!supportsForecast(attributes, type)) return none;

  const rest = await fetchHa("services/weather/get_forecasts?return_response", { method: "POST", body: JSON.stringify({ entity_id: entity, type }) });
  if (rest.ok) {
    const part = entityPart(await rest.json().catch(() => null), "service_response", entity);
    return part === undefined ? none : { forecast: shapeForecast(part, type), unit };
  }

  let answer: unknown;
  try {
    answer = await ask({ type: "call_service", domain: "weather", service: "get_forecasts", service_data: { type }, target: { entity_id: entity }, return_response: true });
  } catch (e) {
    if (e instanceof Error && "haCode" in e && e.haCode === UNSUPPORTED_CODE) return none;
    throw e;
  }
  const part = entityPart(answer, "response", entity);
  return part === undefined ? none : { forecast: shapeForecast(part, type), unit };
}

const MAX_KEYS = 64; // homes x weather entities x types a phone could ask for; a client cycling through names cannot grow it past this

/** Server-side answers per (home, entity, type): hourly 5 minutes, the others 10; browsers asking together share one Home Assistant call. */
export function forecastCache(now: () => number = Date.now) {
  const caches: Record<ForecastType, TtlCache<Forecast>> = {
    daily: ttlCache(forecastTtlMs("daily"), MAX_KEYS, now),
    hourly: ttlCache(forecastTtlMs("hourly"), MAX_KEYS, now),
    twice_daily: ttlCache(forecastTtlMs("twice_daily"), MAX_KEYS, now),
  };
  return { get: (homeId: string, entity: string, type: ForecastType, load: () => Promise<Forecast>) => caches[type].get(`${homeId}\n${entity}`, load) };
}

const FAILURE = "Home Assistant could not read the forecast";

@injectable()
export class WeatherForecastGateway implements IWeatherGateway {
  private readonly cache = forecastCache();

  constructor(@inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService) {}

  read(home: HaHome, entity: string, type: ForecastType): Promise<Forecast> {
    const ask: AskHa = async (command) => {
      await allowHome(home);
      return wsCommand(home.baseUrl, home.token, HaWebSocket, command, FAILURE, 10_000);
    };
    return this.cache.get(home.id, entity, type, () => readForecast(this.ha.fetchOf(home), ask, entity, type));
  }
}
