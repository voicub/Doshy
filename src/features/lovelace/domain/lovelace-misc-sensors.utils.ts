import {
  isPowerUnit,
  isEnergyUnit,
  energyText,
  formatNumber,
  powerText,
  toWatts,
  toWattHours,
} from '@/features/lovelace/domain/lovelace-format.utils';
import { numberOf, stateLabel, unitOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassEntity, SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  areaPath,
  linePath,
  linearScale,
  type Pt,
} from '@/features/lovelace/domain/lovelace-chart-math.utils';

// The tiles of doshy-sensors as data: rows from the config, how a value is written, which threshold it is past, the trend of its history and the little sparkline path. Pure.

export type SensorRow = {
  entity: string;
  name?: string;
  icon?: string;
  color?: string;
  unit?: string;
  decimals?: number;
  warn_above?: number;
  warn_below?: number;
  alert_above?: number;
  alert_below?: number;
  warn_color?: string;
  alert_color?: string;
  sparkline?: boolean;
};

export type Level = 'ok' | 'warn' | 'alert';
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;

/** Which threshold the value is past: alert beats warn; no value is ok. */
export function thresholdLevel(
  v: number | null,
  row: Pick<SensorRow, 'warn_above' | 'warn_below' | 'alert_above' | 'alert_below'>,
): Level {
  if (v === null || !Number.isFinite(v)) return 'ok';
  const past = (above?: number, below?: number): boolean =>
    (num(above) !== undefined && v > (above as number)) ||
    (num(below) !== undefined && v < (below as number));
  if (past(row.alert_above, row.alert_below)) return 'alert';
  return past(row.warn_above, row.warn_below) ? 'warn' : 'ok';
}

export type ValueParts = { value: string; unit: string; numeric: number | null };

/** A state as a big value and a small unit: numbers with `decimals` (else sensible), power and energy scaled to kW and kWh, anything else as words. */
export function valueParts(
  st: HassEntity | undefined,
  row: Pick<SensorRow, 'unit' | 'decimals'>,
  locale?: string,
): ValueParts {
  const numeric = numberOf(st);
  if (!st || numeric === null) return { value: stateLabel(st, locale), unit: '', numeric: null };
  const unit = row.unit ?? unitOf(st);
  if (row.unit === undefined && row.decimals === undefined) {
    const text =
      toWatts(numeric, unit) !== null && isPowerUnit(unit)
        ? powerText(toWatts(numeric, unit) as number, locale)
        : toWattHours(numeric, unit) !== null && isEnergyUnit(unit)
          ? energyText(toWattHours(numeric, unit) as number, locale)
          : '';
    if (text) {
      const cut = text.lastIndexOf(' ');
      return { value: text.slice(0, cut), unit: text.slice(cut + 1), numeric };
    }
  }
  return { value: formatNumber(numeric, row.decimals, locale), unit, numeric };
}

export type Trend = { dir: 'up' | 'down' | 'flat'; delta: number };
/** Trend of a series: up or down when the last value moved more than 5% of the series' own range from the first, else flat. */
export function trendOf(points: readonly SeriesPoint[]): Trend {
  if (points.length < 2) return { dir: 'flat', delta: 0 };
  const first = points[0].v;
  const last = points[points.length - 1].v;
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of points) {
    lo = Math.min(lo, p.v);
    hi = Math.max(hi, p.v);
  }
  const delta = last - first;
  if (hi === lo || Math.abs(delta) <= (hi - lo) * 0.05) return { dir: 'flat', delta };
  return { dir: delta > 0 ? 'up' : 'down', delta };
}

export type Spark = { line: string; area: string; last: Pt | null };

/** The sparkline of a series in a `w` by `h` box (with `pad` inside): a line path, a closed area path and the last point. Fewer than two points draw nothing. */
export function sparkPaths(points: readonly SeriesPoint[], w: number, h: number, pad = 2): Spark {
  if (points.length < 2 || w <= 2 * pad || h <= 2 * pad) return { line: '', area: '', last: null };
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of points) {
    lo = Math.min(lo, p.v);
    hi = Math.max(hi, p.v);
  }
  const x = linearScale(points[0].t, points[points.length - 1].t, pad, w - pad);
  const y = linearScale(lo, hi, h - pad, pad);
  const pts = points.map((p) => ({ x: x(p.t), y: y(p.v) }));
  return {
    line: linePath(pts, 'spline'),
    area: areaPath(pts, h, 'spline'),
    last: pts[pts.length - 1],
  };
}
