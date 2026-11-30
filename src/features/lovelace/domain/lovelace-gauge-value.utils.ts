import { autoDecimals, formatNumber } from '@/features/lovelace/domain/lovelace-format.utils';
import { GONE_STATES, unitOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';

// Reading the number a gauge or stat tile shows: from the state, an attribute or a template result; text states mapped to numbers; unit conversion, scale and offset. Pure.

export const CONVERSIONS = [
  'none',
  'w_to_kw',
  'kw_to_w',
  'wh_to_kwh',
  'kwh_to_wh',
  'c_to_f',
  'f_to_c',
  'fraction_to_percent',
  'percent_to_fraction',
  'seconds_to_minutes',
  'seconds_to_hours',
  'bytes_to_mb',
  'bytes_to_gb',
] as const;
export type Conversion = (typeof CONVERSIONS)[number];

const CONVERT: Record<Exclude<Conversion, 'none'>, { f: (v: number) => number; unit: string }> = {
  w_to_kw: { f: (v) => v / 1000, unit: 'kW' },
  kw_to_w: { f: (v) => v * 1000, unit: 'W' },
  wh_to_kwh: { f: (v) => v / 1000, unit: 'kWh' },
  kwh_to_wh: { f: (v) => v * 1000, unit: 'Wh' },
  c_to_f: { f: (v) => (v * 9) / 5 + 32, unit: '°F' },
  f_to_c: { f: (v) => ((v - 32) * 5) / 9, unit: '°C' },
  fraction_to_percent: { f: (v) => v * 100, unit: '%' },
  percent_to_fraction: { f: (v) => v / 100, unit: '' },
  seconds_to_minutes: { f: (v) => v / 60, unit: 'min' },
  seconds_to_hours: { f: (v) => v / 3600, unit: 'h' },
  bytes_to_mb: { f: (v) => v / 1e6, unit: 'MB' },
  bytes_to_gb: { f: (v) => v / 1e9, unit: 'GB' },
};

/** A value converted; the unit it is now in (the old one when no conversion applies). */
export function convertValue(
  v: number,
  kind: Conversion | string | undefined,
  unit: string,
): { v: number; unit: string } {
  const c = kind && kind !== 'none' ? CONVERT[kind as Exclude<Conversion, 'none'>] : undefined;
  return c ? { v: c.f(v), unit: c.unit } : { v, unit };
}

export type StateMapRow = { state: string; value: number; label?: string };

export type ReadOptions = {
  attribute?: string;
  /** a rendered template: when not empty it is the raw value instead of the state or attribute */ valueText?: string;
  map?: readonly StateMapRow[];
  convert?: string;
  scale?: number;
  offset?: number;
  /** replaces the unit */ unit?: string;
};

export type Reading = {
  /** the number to draw, or null (unavailable, or text no mapping knows) */ value: number | null;
  /** the unit to show */ unit: string;
  /** the state is unavailable, unknown or the entity is missing */ gone: boolean;
  /** text to show instead of a number (mapped label or the raw text state) */ text?: string;
};

const parseNumber = (raw: unknown): number | null => {
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return null;
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim().replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

/** Parse the rows of `value_map` from config (`{ state, value, label }`); bad rows are dropped. */
export function parseStateMap(raw: unknown): StateMapRow[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r: unknown) => {
    if (!r || typeof r !== 'object') return [];
    const o = r as Record<string, unknown>;
    const value = parseNumber(o.value);
    if (typeof o.state !== 'string' || value === null) return [];
    return [{ state: o.state, value, label: typeof o.label === 'string' ? o.label : undefined }];
  });
}

export function readValue(st: HassEntity | undefined, o: ReadOptions = {}): Reading {
  const baseUnit = o.unit ?? (o.attribute ? '' : unitOf(st));
  const templated = o.valueText !== undefined && o.valueText.trim() !== '';
  if (!templated && (!st || (!o.attribute && GONE_STATES.includes(st.state))))
    return { value: null, unit: baseUnit, gone: true };
  const raw: unknown = templated
    ? o.valueText
    : o.attribute
      ? st?.attributes[o.attribute]
      : st?.state;
  if (!templated && (raw === undefined || raw === null || raw === ''))
    return { value: null, unit: baseUnit, gone: true };
  const key = String(raw).trim().toLowerCase();
  const mapped = o.map?.find((m) => m.state.trim().toLowerCase() === key);
  if (mapped)
    return { value: mapped.value, unit: baseUnit, gone: false, text: mapped.label ?? String(raw) };
  const n = parseNumber(raw);
  if (n === null)
    return { value: null, unit: baseUnit, gone: GONE_STATES.includes(key), text: String(raw) };
  const t = transformNumber(n, o, baseUnit);
  return { value: t.v, unit: o.unit ?? t.unit, gone: false };
}

/** A number through the conversion, the multiplier and the offset of the options (what the gauge does to every reading, history included). */
export function transformNumber(
  v: number,
  o: Pick<ReadOptions, 'convert' | 'scale' | 'offset'>,
  unit: string,
): { v: number; unit: string } {
  const conv = convertValue(v, o.convert, unit);
  return {
    v:
      conv.v * (Number.isFinite(o.scale) ? (o.scale as number) : 1) +
      (Number.isFinite(o.offset) ? (o.offset as number) : 0),
    unit: conv.unit,
  };
}

/** The number as text with `decimals` (automatic when not given). */
export const displayNumber = (v: number | null, decimals?: number, locale?: string): string =>
  v === null || !Number.isFinite(v) ? '' : formatNumber(v, decimals ?? autoDecimals(v), locale);

/** Decimals for a count-up: the config value, else what the value itself needs (0 from 100 up, 1 from 10, else 2) but never more than the number really has. */
export function countDecimals(v: number, decimals?: number): number {
  if (decimals !== undefined && Number.isFinite(decimals))
    return Math.max(0, Math.min(6, Math.round(decimals)));
  if (Number.isInteger(v)) return 0;
  return Math.min(autoDecimals(v), 2);
}

/** The range of a gauge: the config, else an input_number style `min`/`max` attribute, else 0..100. A reversed or empty range falls back to 0..100. */
export function gaugeRange(
  min: number | undefined,
  max: number | undefined,
  st?: HassEntity,
): { min: number; max: number } {
  const a = Number.isFinite(min) ? (min as number) : (parseNumber(st?.attributes.min) ?? 0);
  const b = Number.isFinite(max) ? (max as number) : (parseNumber(st?.attributes.max) ?? 100);
  return b > a ? { min: a, max: b } : { min: 0, max: 100 };
}
