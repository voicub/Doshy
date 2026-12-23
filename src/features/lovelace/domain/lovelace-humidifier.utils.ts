import {
  attrText,
  domainOf,
  isGone,
  numberOf,
} from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';

// A Home Assistant `humidifier` entity (a dehumidifier or a humidifier) or a plain switch standing in for one, read into what the humidity dial card needs: range, step, the target and
// the reading, what the device is doing in words, its modes; the comfort band of the reading; the companion sensors as chips. Pure: a missing or broken entity gives a model that says so.

export type HumidifierKind = 'dehumidifier' | 'humidifier' | 'switch';

export type HumidifierModel = {
  kind: HumidifierKind;
  /** no entity, unavailable or unknown */ gone: boolean;
  on: boolean;
  min: number;
  max: number;
  step: number;
  target: number | null;
  /** the device's own reading, else the humidity sensor's */ current: number | null;
  /** `drying`, `humidifying`, `idle`, `off` or '' */ action: string;
  modes: string[];
  mode: string;
  /** the dial has something to set */ adjustable: boolean;
};

export type HumidifierLimits = { min?: unknown; max?: unknown; step?: unknown };

export const DEFAULT_STEP = 5;
const finite = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);

/** The range: the device's own (default 0 to 100), narrowed by the card's `min` and `max`; a card range that leaves no room is ignored. */
export function humidityRange(
  st: HassEntity | undefined,
  own: HumidifierLimits,
): { min: number; max: number } {
  const lo = numberOf(st, 'min_humidity') ?? 0;
  const hi = numberOf(st, 'max_humidity') ?? 100;
  const deviceMax = hi > lo ? hi : lo + 1;
  const min = Math.max(lo, finite(own.min) ?? lo);
  const max = Math.min(deviceMax, finite(own.max) ?? deviceMax);
  return max > min ? { min, max } : { min: lo, max: deviceMax };
}

/** The step: the card's `step` when it is above 0, else 5 (1 on a range too narrow for fives). */
export const humidityStep = (own: HumidifierLimits, min: number, max: number): number => {
  const s = finite(own.step);
  return s && s > 0 ? s : max - min >= 20 ? DEFAULT_STEP : 1;
};

export function humidifierKind(id: string | undefined, st: HassEntity | undefined): HumidifierKind {
  if (domainOf(id ?? '') !== 'humidifier') return 'switch';
  return attrText(st, 'device_class') === 'dehumidifier' ? 'dehumidifier' : 'humidifier';
}

/** The entity read into the model. `sensor` is the humidity sensor's reading, the fallback when the device reports none. */
export function humidifierModel(
  id: string | undefined,
  st: HassEntity | undefined,
  own: HumidifierLimits,
  sensor: number | null = null,
): HumidifierModel {
  const kind = humidifierKind(id, st);
  const gone = isGone(st);
  const { min, max } = humidityRange(st, own);
  const on = st?.state === 'on';
  const target = kind === 'switch' ? null : numberOf(st, 'humidity');
  return {
    kind,
    gone,
    on,
    min,
    max,
    step: humidityStep(own, min, max),
    target,
    current: numberOf(st, 'current_humidity') ?? sensor,
    action: kind === 'switch' ? '' : (attrText(st, 'action') ?? ''),
    modes: list(st?.attributes.available_modes),
    mode: attrText(st, 'mode') ?? '',
    adjustable: !gone && on && target !== null,
  };
}

export type HumidifierTone = {
  /** a CSS colour, or null for the card accent */ color: string | null;
  /** the device is drying or humidifying right now: the aura glows */ active: boolean;
  label: string;
};

/** Cool teal while drying, the card accent while humidifying (and when idle or just on). */
export const DRYING_COLOR = '#6fd6c4';

export function humidifierTone(m: Pick<HumidifierModel, 'gone' | 'on' | 'action'>): HumidifierTone {
  if (m.gone) return { color: null, active: false, label: 'Unavailable' };
  if (!m.on || m.action === 'off') return { color: null, active: false, label: 'Off' };
  if (m.action === 'drying') return { color: DRYING_COLOR, active: true, label: 'Drying' };
  if (m.action === 'humidifying') return { color: null, active: true, label: 'Humidifying' };
  return { color: null, active: false, label: m.action === 'idle' ? 'Idle' : 'On' };
}

// ---- comfort ------------------------------------------------------------------------------------------------------------------------

export type Comfort = 'dry' | 'ok' | 'humid';
export type ComfortBand = readonly [number, number];
export const DEFAULT_COMFORT: ComfortBand = [40, 60];
export const COMFORT_WORDS: Record<Comfort, string> = {
  dry: 'Too dry',
  ok: 'Comfortable',
  humid: 'Too humid',
};
/** The dot beside each word: the word carries the meaning, the colour only helps. */
export const COMFORT_COLORS: Record<Comfort, string> = {
  dry: '#e3a23c',
  ok: '#46c28a',
  humid: '#6f8cff',
};

/** The comfort band of the config: the default when it says nothing, null when it is not two numbers 0 to 100 in rising order. */
export function parseComfort(raw: unknown): ComfortBand | null {
  if (raw === undefined || raw === null || raw === '') return DEFAULT_COMFORT;
  if (!Array.isArray(raw) || raw.length !== 2) return null;
  const [a, b] = raw as unknown[];
  const lo = finite(a);
  const hi = finite(b);
  return lo !== undefined && hi !== undefined && lo >= 0 && hi <= 100 && lo < hi ? [lo, hi] : null;
}

export const COMFORT_PROBLEM =
  '"comfort" must be two numbers from 0 to 100 in rising order, for example [40, 60].';

export function comfortOf(value: number | null, band: ComfortBand): Comfort | null {
  if (value === null) return null;
  return value < band[0] ? 'dry' : value > band[1] ? 'humid' : 'ok';
}

// ---- companions ---------------------------------------------------------------------------------------------------------------------

export const COMPANION_KEYS = [
  'humidity_sensor',
  'power',
  'energy',
  'temperature',
  'tank_full',
  'connected',
  'fan',
  'plug',
] as const;
export type CompanionKey = (typeof COMPANION_KEYS)[number];

export type Companion = {
  key: CompanionKey;
  entity: string;
  label: string;
  /** the reading in words: `12 W`, `Full`, `On`, `Unavailable` */ value: string;
  icon: string;
  /** `warn` needs a look (a full tank), `dim` is off or unavailable */ tone: '' | 'warn' | 'dim';
};

const LABELS: Record<CompanionKey, string> = {
  humidity_sensor: 'Room',
  power: 'Power',
  energy: 'Energy',
  temperature: 'Temperature',
  tank_full: 'Tank',
  connected: 'Load',
  fan: 'Fan',
  plug: 'Plug',
};
const ICONS: Record<CompanionKey, string> = {
  humidity_sensor: 'mdi:water-percent',
  power: 'mdi:flash',
  energy: 'mdi:lightning-bolt',
  temperature: 'mdi:thermometer',
  tank_full: 'mdi:cup-water',
  connected: 'mdi:power-plug',
  fan: 'mdi:fan',
  plug: 'mdi:power-socket-eu',
};

/** One companion of the config as a chip or tile, or null when the key is unset. `words` is the state of an entity as Home Assistant would say it (`12 W`, `On`). */
export function companionOf(
  key: CompanionKey,
  entity: unknown,
  st: HassEntity | undefined,
  words: (id: string) => string,
): Companion | null {
  if (typeof entity !== 'string' || !entity) return null;
  const base = { key, entity, label: LABELS[key], icon: ICONS[key] };
  if (isGone(st)) return { ...base, value: st ? words(entity) : 'Not found', tone: 'dim' };
  const on = st?.state === 'on';
  if (key === 'tank_full')
    return {
      ...base,
      value: on ? 'Full' : 'Not full',
      icon: on ? 'mdi:water-alert' : base.icon,
      tone: on ? 'warn' : '',
    };
  if (key === 'connected')
    return {
      ...base,
      value: on ? 'Connected' : 'Not connected',
      icon: on ? base.icon : 'mdi:power-plug-off',
      tone: on ? '' : 'dim',
    };
  return { ...base, value: words(entity), tone: key === 'plug' && !on ? 'dim' : '' };
}

export const companionsOf = (
  cfg: Partial<Record<CompanionKey, unknown>>,
  st: (id: string) => HassEntity | undefined,
  words: (id: string) => string,
  keys: readonly CompanionKey[] = COMPANION_KEYS,
): Companion[] =>
  keys.flatMap((k) => {
    const id = cfg[k];
    const c = companionOf(k, id, typeof id === 'string' ? st(id) : undefined, words);
    return c ? [c] : [];
  });

/** The humidity sensor's reading as a number (the device's own fallback), null when it reports nothing usable. */
export const sensorReading = (st: HassEntity | undefined): number | null =>
  isGone(st) ? null : numberOf(st);

// ---- trail --------------------------------------------------------------------------------------------------------------------------

export type TrailPoint = { t: number; v: number };
const TRAIL_MAX = 120;
const TRAIL_SPAN_MS = 6 * 3_600_000;

/** The in-memory trail of the reading with `v` added (nothing new when it did not change, and only the last six hours, at most 120 points). */
export function appendTrail(trail: readonly TrailPoint[], now: number, v: number): TrailPoint[] {
  const kept = trail.filter((p) => now - p.t <= TRAIL_SPAN_MS);
  const last = kept[kept.length - 1];
  return (last && last.v === v ? kept : [...kept, { t: now, v }]).slice(-TRAIL_MAX);
}
