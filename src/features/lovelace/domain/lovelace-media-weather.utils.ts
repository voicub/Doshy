import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';

// What the weather card knows about "now": which scene a condition is, whether it is night, the wind as a compass, the UV scale and the readings of the weather entity (already
// in the units the person chose in Home Assistant: the attributes carry the unit next to the number). Pure.

export type SceneKind = 'sun' | 'night' | 'clouds' | 'rain' | 'snow' | 'storm' | 'fog';
export type Scene = {
  kind: SceneKind;
  /** 0 none, 1 light, 2 heavy: rain and snow fall, clouds thicken */ intensity: 0 | 1 | 2;
  /** a cloud in front of the sun or the moon */ partly: boolean;
  windy: boolean;
  label: string;
  /** the orb gradient, light to dark, as CSS colours */ palette: readonly [string, string, string];
};

const PALETTE: Record<SceneKind, readonly [string, string, string]> = {
  sun: ['#ffe9a8', '#ffb347', '#ff7a45'],
  night: ['#5b6bd6', '#2a2f7a', '#0e1033'],
  clouds: ['#c4d0de', '#8497ad', '#566579'],
  rain: ['#8fb4d9', '#4b6f96', '#243b57'],
  snow: ['#d6e6f6', '#8aaed3', '#5a7ca4'],
  storm: ['#8a7fb8', '#473f78', '#1c1840'],
  fog: ['#d8dde3', '#aab3be', '#7f8a97'],
};

type Rule = {
  kind: SceneKind;
  intensity: 0 | 1 | 2;
  partly?: boolean;
  windy?: boolean;
  label: string;
};

const CONDITIONS: Record<string, Rule> = {
  sunny: { kind: 'sun', intensity: 0, label: 'Sunny' },
  'clear-night': { kind: 'night', intensity: 0, label: 'Clear night' },
  partlycloudy: { kind: 'sun', intensity: 1, partly: true, label: 'Partly cloudy' },
  cloudy: { kind: 'clouds', intensity: 1, label: 'Cloudy' },
  fog: { kind: 'fog', intensity: 1, label: 'Fog' },
  rainy: { kind: 'rain', intensity: 1, label: 'Rain' },
  pouring: { kind: 'rain', intensity: 2, label: 'Pouring rain' },
  hail: { kind: 'rain', intensity: 2, label: 'Hail' },
  lightning: { kind: 'storm', intensity: 1, label: 'Thunderstorm' },
  'lightning-rainy': { kind: 'storm', intensity: 2, label: 'Thunderstorm and rain' },
  snowy: { kind: 'snow', intensity: 1, label: 'Snow' },
  'snowy-rainy': { kind: 'snow', intensity: 2, label: 'Sleet' },
  windy: { kind: 'clouds', intensity: 0, windy: true, label: 'Windy' },
  'windy-variant': { kind: 'clouds', intensity: 1, windy: true, label: 'Windy and cloudy' },
  exceptional: { kind: 'storm', intensity: 1, label: 'Exceptional' },
};

/** Night from the sun entity (`below_horizon`), else from the clock (before 6 or from 20). */
export function isNight(sun: HassEntity | undefined, now: number): boolean {
  if (sun?.state === 'below_horizon') return true;
  if (sun?.state === 'above_horizon') return false;
  const h = new Date(now).getHours();
  return h < 6 || h >= 20;
}

/** The scene a Home Assistant weather condition is. A sunny or partly cloudy day turns into the matching night. Unknown conditions are plain clouds. */
export function sceneOf(condition: unknown, night: boolean): Scene {
  const key = typeof condition === 'string' ? condition.toLowerCase() : '';
  const rule = CONDITIONS[key] ?? {
    kind: 'clouds' as const,
    intensity: 1 as const,
    label: key ? key.replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase()) : 'No data',
  };
  const kind: SceneKind = night && rule.kind === 'sun' ? 'night' : rule.kind;
  const label = night && key === 'partlycloudy' ? 'Partly cloudy night' : rule.label;
  return {
    kind,
    intensity: rule.intensity,
    partly: !!rule.partly,
    windy: !!rule.windy,
    label,
    palette: PALETTE[kind],
  };
}

const CARDINALS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
];

/** Degrees 0..360 from a bearing that is a number, a numeric text or a cardinal (`SW`); null for anything else. */
export function bearingDegrees(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return ((raw % 360) + 360) % 360;
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const n = Number(raw);
  if (Number.isFinite(n)) return ((n % 360) + 360) % 360;
  const i = CARDINALS.indexOf(raw.trim().toUpperCase());
  return i < 0 ? null : i * 22.5;
}

/** `SW` for 225 degrees. */
export const compassText = (deg: number): string =>
  CARDINALS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];

export type UvLevel = { label: string; color: string; fraction: number };
const UV_STEPS: readonly { upTo: number; label: string; color: string }[] = [
  { upTo: 3, label: 'Low', color: '#3dd68c' },
  { upTo: 6, label: 'Moderate', color: '#ffd166' },
  { upTo: 8, label: 'High', color: '#ff9f43' },
  { upTo: 11, label: 'Very high', color: '#ff5d5d' },
  { upTo: Infinity, label: 'Extreme', color: '#b565ff' },
];
const UV_MAX = 11;

/** The WHO UV scale: its word, colour and where it sits on a 0..11 gauge. */
export function uvLevel(uv: number): UvLevel {
  const v = Math.max(0, uv);
  const step = UV_STEPS.find((s) => v < s.upTo) ?? UV_STEPS[UV_STEPS.length - 1];
  return { label: step.label, color: step.color, fraction: clamp(v / UV_MAX, 0, 1) };
}

export type Reading = { value: number; unit: string };
const reading = (
  st: HassEntity,
  key: string,
  unitKey: string,
  fallbackUnit: string,
): Reading | null => {
  const raw = st.attributes[key];
  const v =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && raw.trim() !== ''
        ? Number(raw)
        : NaN;
  if (!Number.isFinite(v)) return null;
  const u = st.attributes[unitKey];
  return { value: v, unit: typeof u === 'string' && u ? u : fallbackUnit };
};

export type Conditions = {
  condition: string;
  temperature: Reading | null;
  feels: Reading | null;
  humidity: number | null;
  wind: Reading | null;
  bearing: number | null;
  gust: Reading | null;
  pressure: Reading | null;
  uv: number | null;
  visibility: Reading | null;
  dew: Reading | null;
  clouds: number | null;
};

/** The current readings of a weather entity. `tempUnit` is Home Assistant's own temperature unit (`hass.config.unit_system.temperature`), used when the entity names none. */
export function conditionsOf(st: HassEntity | undefined, tempUnit = '°C'): Conditions {
  const none: Conditions = {
    condition: '',
    temperature: null,
    feels: null,
    humidity: null,
    wind: null,
    bearing: null,
    gust: null,
    pressure: null,
    uv: null,
    visibility: null,
    dew: null,
    clouds: null,
  };
  if (!st) return none;
  const a = st.attributes;
  const hum = reading(st, 'humidity', '', '%');
  const uv = reading(st, 'uv_index', '', '');
  const cl = reading(st, 'cloud_coverage', '', '%');
  return {
    condition: st.state,
    temperature: reading(st, 'temperature', 'temperature_unit', tempUnit),
    feels: reading(st, 'apparent_temperature', 'temperature_unit', tempUnit),
    humidity: hum?.value ?? null,
    wind: reading(st, 'wind_speed', 'wind_speed_unit', 'km/h'),
    bearing: bearingDegrees(a.wind_bearing),
    gust: reading(st, 'wind_gust_speed', 'wind_speed_unit', 'km/h'),
    pressure: reading(st, 'pressure', 'pressure_unit', 'hPa'),
    uv: uv?.value ?? null,
    visibility: reading(st, 'visibility', 'visibility_unit', 'km'),
    dew: reading(st, 'dew_point', 'temperature_unit', tempUnit),
    clouds: cl?.value ?? null,
  };
}

/** `17°` for a temperature reading; with `unit` the unit letters follow (`17 °C`). */
export function degreesText(r: Reading | null, withUnit = false): string {
  if (!r) return '';
  const n = Math.round(r.value);
  const u = r.unit.replace('°', '');
  return withUnit && u ? `${n}°${u}` : `${n}°`;
}
