import {
  linearScale,
  linePath,
  areaPath,
  bandPath,
  niceDomain,
  type Pt,
} from '@/features/lovelace/domain/lovelace-chart-math.utils';
import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';

// Forecasts: the entries Home Assistant sends (daily, hourly, twice daily, or the legacy `forecast` attribute) read into one shape, which of them an entity supports, the window
// the card shows, the labels, and the geometry of the temperature curve (smooth high and low lines, the band between, the precipitation bars). Pure.

export type ForecastType = 'daily' | 'hourly' | 'twice_daily';
export const FORECAST_FEATURE: Record<ForecastType, number> = {
  daily: 1,
  hourly: 2,
  twice_daily: 4,
};

export type ForecastEntry = {
  /** ms */ t: number;
  high: number | null;
  low: number | null;
  condition: string;
  /** precipitation amount in the entity's unit */ precip: number | null;
  /** chance of precipitation, percent */ pop: number | null;
  /** twice daily: false for the night entry */ daytime: boolean | null;
};

const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v)
    ? v
    : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))
      ? Number(v)
      : null;

/** Forecast rows from an answer or an attribute: valid ones only (a time and a temperature), sorted by time. Anything else gives an empty list. */
export function normalizeForecast(raw: unknown): ForecastEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: ForecastEntry[] = [];
  for (const r of raw) {
    if (typeof r !== 'object' || r === null) continue;
    const row = r as Record<string, unknown>;
    const t =
      typeof row.datetime === 'string' || typeof row.datetime === 'number'
        ? Date.parse(String(row.datetime))
        : NaN;
    const high = num(row.temperature);
    if (!Number.isFinite(t) || high === null) continue;
    out.push({
      t,
      high,
      low: num(row.templow),
      condition: typeof row.condition === 'string' ? row.condition : '',
      precip: num(row.precipitation),
      pop: num(row.precipitation_probability),
      daytime: typeof row.is_daytime === 'boolean' ? row.is_daytime : null,
    });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** Which forecast types a weather entity offers (the `supported_features` bits). A missing bitmask means unknown: every type may be tried. */
export function forecastSupport(st: HassEntity | undefined): Record<ForecastType, boolean> {
  const f = st?.attributes.supported_features;
  if (typeof f !== 'number') return { daily: true, hourly: true, twice_daily: true };
  return { daily: (f & 1) !== 0, hourly: (f & 2) !== 0, twice_daily: (f & 4) !== 0 };
}

/** The legacy `forecast` attribute (older integrations and Home Assistant before 2023.9). */
export const legacyForecast = (st: HassEntity | undefined): ForecastEntry[] =>
  normalizeForecast(st?.attributes.forecast);

const HOUR = 3_600_000;

/** The next `count` entries from now: the entry that covers this moment (an hour or a day wide) is kept, earlier ones are dropped. */
export function windowFrom(
  entries: readonly ForecastEntry[],
  now: number,
  count: number,
  type: ForecastType,
): ForecastEntry[] {
  const span = type === 'hourly' ? HOUR : type === 'twice_daily' ? 12 * HOUR : 24 * HOUR;
  const from = entries.findIndex((e) => e.t + span > now);
  return from < 0 ? [] : entries.slice(from, from + Math.max(0, Math.floor(count)));
}

/** `Today`, then the short weekday (`Tue`); twice daily entries read `Tue` and `Tue night`. */
export function dayLabel(e: ForecastEntry, now: number, locale?: string): string {
  const d = new Date(e.t);
  const same = d.toDateString() === new Date(now).toDateString();
  const day = same ? 'Today' : safeFormat(locale, { weekday: 'short' }, d);
  return e.daytime === false ? `${day} night` : day;
}

/** `14` or `2 pm` for an hour of the forecast; `hour12` undefined follows the locale. */
export function hourLabel(t: number, locale?: string, hour12?: boolean): string {
  return safeFormat(
    locale,
    { hour: 'numeric', ...(hour12 === undefined ? {} : { hour12 }) },
    new Date(t),
  );
}

function safeFormat(locale: string | undefined, opts: Intl.DateTimeFormatOptions, d: Date): string {
  try {
    return new Intl.DateTimeFormat(locale, opts).format(d);
  } catch {
    return new Intl.DateTimeFormat('en', opts).format(d);
  }
}

export type CurveColumn = {
  x: number;
  entry: ForecastEntry;
  yHigh: number;
  yLow: number | null;
  barH: number;
};
export type CurveLayout = {
  width: number;
  height: number;
  cols: CurveColumn[];
  high: string;
  low: string;
  band: string;
  area: string;
  min: number;
  max: number;
  /** the y of 0 degrees when it lies inside the plot (for a frost line), else null */ zeroY:
    number | null;
  /** true when a column has a low: the high and low lines and the band are drawn */ ranged: boolean;
  colWidth: number;
};

export type CurveOptions = {
  width: number;
  height: number;
  padTop?: number;
  padBottom?: number;
  barMax?: number;
  minCol?: number;
};

/**
 * The geometry of a forecast curve: one column per entry at equal width (at least `minCol` px each, so a long list is wider than `width` and scrolls), the high line, the low
 * line, the band between, an area under the high line, and per column the height of its precipitation bar (chance of rain, else the amount against the heaviest).
 */
export function curveLayout(entries: readonly ForecastEntry[], o: CurveOptions): CurveLayout {
  const n = entries.length;
  const minCol = o.minCol ?? 0;
  const colWidth = n ? Math.max(minCol, o.width / n) : 0;
  const width = colWidth * n;
  const padTop = o.padTop ?? 18;
  const padBottom = o.padBottom ?? 8;
  const barMax = o.barMax ?? 0;
  const highs = entries.map((e) => e.high ?? 0);
  const lows = entries.map((e) => e.low ?? e.high ?? 0);
  const lo = n ? Math.min(...lows) : 0;
  const hi = n ? Math.max(...highs) : 1;
  const [d0, d1] = niceDomain(lo, hi, { pad: 0.12, count: 4 });
  const y = linearScale(d0, d1, o.height - padBottom - barMax, padTop);
  const amountMax = Math.max(0, ...entries.map((e) => e.precip ?? 0));
  const cols: CurveColumn[] = entries.map((e, i) => {
    const share =
      e.pop !== null
        ? clamp(e.pop / 100, 0, 1)
        : amountMax > 0 && e.precip !== null
          ? clamp(e.precip / amountMax, 0, 1)
          : 0;
    return {
      x: colWidth * (i + 0.5),
      entry: e,
      yHigh: y(e.high ?? 0),
      yLow: e.low === null ? null : y(e.low),
      barH: Math.round(share * barMax * 10) / 10,
    };
  });
  const hiPts: Pt[] = cols.map((c) => ({ x: c.x, y: c.yHigh }));
  const ranged = n > 0 && cols.every((c) => c.yLow !== null);
  const loPts: Pt[] = ranged ? cols.map((c) => ({ x: c.x, y: c.yLow ?? c.yHigh })) : [];
  const base = o.height - padBottom - barMax;
  return {
    width,
    height: o.height,
    cols,
    high: linePath(hiPts, 'spline'),
    low: ranged ? linePath(loPts, 'spline') : '',
    band: ranged ? bandPath(hiPts, loPts, 'spline') : '',
    area: ranged ? '' : areaPath(hiPts, base, 'spline'),
    min: lo,
    max: hi,
    zeroY: d0 < 0 && d1 > 0 ? y(0) : null,
    ranged,
    colWidth,
  };
}
