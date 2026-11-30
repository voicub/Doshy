// Numbers and units for display: decimals that fit the size of the value, W to kW, Wh to kWh to MWh, Celsius and Fahrenheit. Pure.

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** A sensible number of decimals for a value: 0 from 100 up, 1 from 10 up, else 2 (trailing zeros are dropped by `formatNumber`). */
export const autoDecimals = (v: number): number =>
  Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2;

export function formatNumber(v: number, decimals?: number, locale?: string): string {
  if (!Number.isFinite(v)) return '';
  const d = decimals ?? autoDecimals(v);
  try {
    return new Intl.NumberFormat(locale, {
      maximumFractionDigits: d,
      minimumFractionDigits: 0,
    }).format(v);
  } catch {
    return String(Math.round(v * 10 ** d) / 10 ** d);
  }
}

/** `1234` -> `1.2k`, for tight spaces (axis labels, badges). */
export function compactNumber(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${+(v / 1e9).toFixed(1)}G`;
  if (a >= 1e6) return `${+(v / 1e6).toFixed(1)}M`;
  if (a >= 1e4) return `${+(v / 1e3).toFixed(0)}k`;
  if (a >= 1e3) return `${+(v / 1e3).toFixed(1)}k`;
  if (a >= 100) return String(Math.round(v));
  return String(+v.toFixed(a >= 10 ? 1 : 2));
}

const POWER_TO_W: Record<string, number> = { w: 1, kw: 1e3, gw: 1e9 };
const ENERGY_TO_WH: Record<string, number> = { wh: 1, kwh: 1e3, mwh: 1e6, gwh: 1e9 };

const UNIT_KEY = (u: string): string => u.trim().toLowerCase();
/** Home Assistant writes milliwatt as `mW` and megawatt as `MW`: the case tells them apart. */
const powerFactor = (unit: string): number | undefined => {
  const u = unit.trim();
  if (u === 'mW') return 1e-3;
  if (u === 'MW') return 1e6;
  return POWER_TO_W[UNIT_KEY(u)];
};
export const isPowerUnit = (u: string): boolean => powerFactor(u) !== undefined;
export const isEnergyUnit = (u: string): boolean => UNIT_KEY(u) in ENERGY_TO_WH;

/** A power reading in watts (W, kW, MW, GW, mW), or null when `unit` is not a power unit. */
export function toWatts(v: number, unit: string): number | null {
  const f = powerFactor(unit);
  return f === undefined ? null : v * f;
}
/** An energy reading in watt hours, or null when `unit` is not an energy unit. */
export function toWattHours(v: number, unit: string): number | null {
  const f = ENERGY_TO_WH[UNIT_KEY(unit)];
  return f === undefined ? null : v * f;
}

/** Watts as the shortest readable text: `850 W`, `1.4 kW`. */
export function powerText(w: number, locale?: string): string {
  const a = Math.abs(w);
  return a >= 1000
    ? `${formatNumber(w / 1000, a >= 10000 ? 1 : 2, locale)} kW`
    : `${formatNumber(w, 0, locale)} W`;
}
/** Watt hours as the shortest readable text: `640 Wh`, `12.4 kWh`, `3.1 MWh`. */
export function energyText(wh: number, locale?: string): string {
  const a = Math.abs(wh);
  if (a >= 1e6) return `${formatNumber(wh / 1e6, 2, locale)} MWh`;
  if (a >= 1000) return `${formatNumber(wh / 1000, a >= 1e4 ? 1 : 2, locale)} kWh`;
  return `${formatNumber(wh, 0, locale)} Wh`;
}

export const celsiusOf = (v: number, unit: string): number =>
  /f/i.test(unit) ? ((v - 32) * 5) / 9 : v;
export const toUnitTemp = (c: number, unit: string): number =>
  /f/i.test(unit) ? (c * 9) / 5 + 32 : c;

/** A value with its unit, power and energy scaled (`1500 W` -> `1.5 kW`), anything else as is. */
export function withUnit(v: number, unit: string, decimals?: number, locale?: string): string {
  const w = toWatts(v, unit);
  if (w !== null) return powerText(w, locale);
  const wh = toWattHours(v, unit);
  if (wh !== null) return energyText(wh, locale);
  const n = formatNumber(v, decimals, locale);
  return unit ? `${n}${unit === '%' || unit.startsWith('°') ? '' : ' '}${unit}` : n;
}

/** `1h 05m`, `3d 4h`, `42s`. */
export function durationText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m) return `${m}m`;
  return `${s}s`;
}
