// The weather forecast the mobile weather card shows: what the browser may ask for, and how Home Assistant's `weather.get_forecasts` answer is shaped into rows.
// Pure (no network): src/features/weather/data/weather-forecast.gateway.ts asks Home Assistant, src/features/weather/data/weather.http.repository.ts asks that route.
import { isRecord } from '@/core/utils/guards.utils';

export type ForecastType = 'daily' | 'hourly' | 'twice_daily';
export const FORECAST_TYPES: readonly ForecastType[] = ['daily', 'hourly', 'twice_daily'];

/** The condition words Home Assistant's weather entities use (the `weather` integration's own list). Anything else is "unknown". */
export const WEATHER_CONDITIONS = [
  'clear-night',
  'cloudy',
  'exceptional',
  'fog',
  'hail',
  'lightning',
  'lightning-rainy',
  'partlycloudy',
  'pouring',
  'rainy',
  'snowy',
  'snowy-rainy',
  'sunny',
  'windy',
  'windy-variant',
] as const;
export type WeatherCondition = (typeof WEATHER_CONDITIONS)[number] | 'unknown';

/** One forecast step. Every number is null when Home Assistant (or the weather source) does not give it. */
export type ForecastRow = {
  /** ISO 8601 as Home Assistant sent it (a date-only string for some daily sources). */
  time: string;
  condition: WeatherCondition;
  temperature: number | null;
  /** The low of the day (daily and twice-daily forecasts). */
  templow: number | null;
  precipitation: number | null;
  /** 0..100 */
  precipitationProbability: number | null;
  windSpeed: number | null;
};
export type Forecast = { forecast: ForecastRow[]; unit: string; error?: string };

/** Rows kept per type: two days of hours, ten days, ten days of day+night. More is never drawn on a phone. */
export const MAX_ROWS: Record<ForecastType, number> = { hourly: 48, daily: 10, twice_daily: 20 };
export const DEFAULT_UNIT = '°C';
const MAX_UNIT_CHARS = 8;
const MAX_TIME_CHARS = 40;
/** weather.* entity ids only: the id goes into a Home Assistant service call, so nothing else may pass. */
export const WEATHER_ENTITY = /^weather\.[a-z0-9_]{1,64}$/;

const MINUTE = 60_000;
/** How long a shaped answer is kept (server cache; the browser keeps it for 5 minutes). Hourly goes stale sooner. */
export const forecastTtlMs = (type: ForecastType): number => (type === 'hourly' ? 5 : 10) * MINUTE;

const isType = (v: string): v is ForecastType => (FORECAST_TYPES as readonly string[]).includes(v);

/** The query of GET /api/ha/weather: a weather entity id and a forecast type (default daily). The error is a plain sentence. */
export function parseForecastQuery(
  entity: string | null,
  type: string | null,
): { ok: true; entity: string; type: ForecastType } | { ok: false; error: string } {
  if (entity === null || !WEATHER_ENTITY.test(entity))
    return { ok: false, error: 'Choose a weather entity (weather.something).' };
  const t = type === null || type === '' ? 'daily' : type;
  if (!isType(t))
    return { ok: false, error: 'The forecast type must be daily, hourly or twice_daily.' };
  return { ok: true, entity, type: t };
}

/** "This weather source has no hourly forecast." (the sentence the card shows when the entity cannot give that type) */
export const noForecastMessage = (type: ForecastType): string =>
  `This weather source has no ${type === 'twice_daily' ? 'twice-daily' : type} forecast.`;

// supported_features bits of a weather entity (homeassistant/components/weather: WeatherEntityFeature).
const FEATURE_BIT: Record<ForecastType, number> = { daily: 1, hourly: 2, twice_daily: 4 };

/** False only when the entity says which forecasts it has and this type is not one of them (no point asking Home Assistant then). */
export function supportsForecast(attributes: unknown, type: ForecastType): boolean {
  const features = isRecord(attributes) ? attributes.supported_features : undefined;
  return (
    typeof features !== 'number' ||
    !Number.isInteger(features) ||
    (features & FEATURE_BIT[type]) !== 0
  );
}

/** The unit the temperatures are in: the entity's temperature_unit, else °C. */
export function forecastUnit(attributes: unknown): string {
  const u = isRecord(attributes) ? attributes.temperature_unit : undefined;
  return typeof u === 'string' && u.trim() !== '' && u.length <= MAX_UNIT_CHARS
    ? u.trim()
    : DEFAULT_UNIT;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Home Assistant's condition word if it is one of the known ones, else "unknown". */
export function normaliseCondition(v: unknown): WeatherCondition {
  const c = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return (WEATHER_CONDITIONS as readonly string[]).includes(c)
    ? (c as WeatherCondition)
    : 'unknown';
}

/** The rows of `{ forecast: [...] }` (one entity's part of a `weather.get_forecasts` answer): rows without a readable time are dropped, the list is cut to the type's limit. */
export function shapeForecast(raw: unknown, type: ForecastType): ForecastRow[] {
  const list = isRecord(raw) && Array.isArray(raw.forecast) ? raw.forecast : [];
  const rows: ForecastRow[] = [];
  for (const r of list) {
    if (rows.length >= MAX_ROWS[type]) break;
    if (!isRecord(r) || typeof r.datetime !== 'string') continue;
    const time = r.datetime.trim();
    if (time === '' || time.length > MAX_TIME_CHARS || Number.isNaN(Date.parse(time))) continue;
    const probability = num(r.precipitation_probability);
    rows.push({
      time,
      condition: normaliseCondition(r.condition),
      temperature: num(r.temperature),
      templow: num(r.templow),
      precipitation: num(r.precipitation),
      precipitationProbability:
        probability === null ? null : Math.min(100, Math.max(0, probability)),
      windSpeed: num(r.wind_speed),
    });
  }
  return rows;
}

/** Reads the browser-side copy of the route's answer; anything else (an old server, an error page) is refused so the card never draws junk. */
export function parseForecastWire(body: unknown): Forecast {
  if (!isRecord(body) || !Array.isArray(body.forecast))
    throw new Error('The server sent a forecast the dashboard cannot read.');
  const unit = typeof body.unit === 'string' && body.unit !== '' ? body.unit : DEFAULT_UNIT;
  // The wire rows have the same shape as ForecastRow; each field is checked again rather than cast.
  const rows: ForecastRow[] = [];
  for (const r of body.forecast) {
    if (!isRecord(r) || typeof r.time !== 'string') continue;
    rows.push({
      time: r.time,
      condition: normaliseCondition(r.condition),
      temperature: num(r.temperature),
      templow: num(r.templow),
      precipitation: num(r.precipitation),
      precipitationProbability: num(r.precipitationProbability),
      windSpeed: num(r.windSpeed),
    });
  }
  return {
    forecast: rows,
    unit,
    ...(typeof body.error === 'string' && body.error !== '' ? { error: body.error } : {}),
  };
}
