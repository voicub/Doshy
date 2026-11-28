# Weather forecast

The mobile weather card shows a forecast read from a Home Assistant `weather.*` entity. Reading it is read-only: nothing is written to Home Assistant.

## Route

`GET /api/ha/weather?entity=weather.home&type=daily|hourly|twice_daily` (type defaults to `daily`). The home is chosen by the `X-Doshy-Home` header like every `/api/ha/*` route ([multi-home.md](multi-home.md)).

- `entity` must match `weather.[a-z0-9_]{1,64}` and exist in Home Assistant (`400` for a bad id or type, `404` for an entity Home Assistant does not have).
- Home Assistant 2024.3 removed the `forecast` attribute, so the server calls the response service `weather.get_forecasts`: `POST /api/services/weather/get_forecasts?return_response` with `{ entity_id, type }`. If Home Assistant rejects that, it sends the same service over the WebSocket (`call_service` with `return_response: true`). This is the only service the route ever sends, and it returns data without changing any state.
- An entity whose `supported_features` leaves out the type, or that answers "validation error", is not an error: `200 { forecast: [], unit, error: "This weather source has no hourly forecast." }`.
- Home Assistant unreachable or answering badly: `502 { error }` with a plain sentence.

## Answer

```ts
{ forecast: { time: string; condition: string; temperature: number | null; templow: number | null;
              precipitation: number | null; precipitationProbability: number | null; windSpeed: number | null }[];
  unit: string; error?: string }
```

- `time` is the ISO string Home Assistant sent (some daily sources send a date only). Rows without a readable time are dropped.
- `condition` is one of Home Assistant's words (`clear-night`, `cloudy`, `exceptional`, `fog`, `hail`, `lightning`, `lightning-rainy`, `partlycloudy`, `pouring`, `rainy`, `snowy`, `snowy-rainy`, `sunny`, `windy`, `windy-variant`) or `unknown`.
- Numbers are `null` when missing or not finite; `precipitationProbability` is clamped to 0..100. `unit` is the temperature unit (the entity's `temperature_unit`, else `°C`); precipitation and wind use the entity's own units, which the route does not report.
- Limits: 48 hourly rows, 10 daily, 20 twice-daily, in Home Assistant's order.

## Caching

Server: per (home, entity, type), 10 minutes (hourly 5), browsers asking together share one Home Assistant call, a failed read is never kept, at most 64 keys per type. Browser (`src/features/weather/data/weather.http.repository.ts`, `fetchForecast(entity, type, signal?)`): 5 minutes per home, entity and type, at most 24 entries; it never polls by itself.

Code: `src/features/weather/domain/weather-forecast.model.ts` (validation and shaping), `src/features/weather/data/weather-forecast.gateway.ts` (the Home Assistant call and cache), `src/app/api/ha/weather/route.ts`.

## Verified and not verified

Verified: unit tests with a fake Home Assistant (REST, WebSocket fallback, unsupported type, cache expiry); a real Home Assistant answering daily (6 rows) and hourly (48 rows) for one entity, and the 400/404 answers.

Not verified: which of REST or the WebSocket fallback served the real answers (both are implemented and unit tested); an entity with `twice_daily` support; a second home.
