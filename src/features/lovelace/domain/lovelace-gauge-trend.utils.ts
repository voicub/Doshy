import { bucketize, valueAt, type Period } from '@/features/lovelace/domain/lovelace-series.utils';
import {
  areaPath,
  linePath,
  linearScale,
  type LineMode,
  type Pt,
} from '@/features/lovelace/domain/lovelace-chart-math.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';

// Change over time and tiny trend graphs: delta and percent against an earlier value, the direction of a change, and the paths of a sparkline (line, area, bars, dots) with its
// extremes. Pure.

export type Direction = 'up' | 'down' | 'flat';

/** `cur - prev`, or null when either is missing. */
export const deltaOf = (cur: number | null, prev: number | null): number | null =>
  cur === null || prev === null || !Number.isFinite(cur) || !Number.isFinite(prev)
    ? null
    : cur - prev;

/** The change in percent of the earlier value (relative to its size, so a fall from -10 to -5 is a rise). Null when the earlier value is 0 or missing. */
export function percentChange(cur: number | null, prev: number | null): number | null {
  const d = deltaOf(cur, prev);
  if (d === null || prev === null || prev === 0) return null;
  return (d / Math.abs(prev)) * 100;
}

/** Up, down or flat; a change smaller than `tolerance` (absolute) counts as flat. */
export const trendOf = (delta: number | null, tolerance = 0): Direction =>
  delta === null || Math.abs(delta) <= tolerance ? 'flat' : delta > 0 ? 'up' : 'down';

/** The value at `at` from a series: interpolated inside it, else the nearest end. Null for an empty series. */
export function valueAround(pts: readonly SeriesPoint[], at: number): number | null {
  if (!pts.length) return null;
  const inside = valueAt(pts, at);
  if (inside !== null) return inside;
  return at < pts[0].t ? pts[0].v : pts[pts.length - 1].v;
}

export type Summary = {
  min: number;
  max: number;
  avg: number;
  first: number;
  last: number;
  count: number;
};

export function summarize(pts: readonly SeriesPoint[]): Summary | null {
  if (!pts.length) return null;
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  for (const p of pts) {
    min = Math.min(min, p.v);
    max = Math.max(max, p.v);
    sum += p.v;
  }
  return {
    min,
    max,
    avg: sum / pts.length,
    first: pts[0].v,
    last: pts[pts.length - 1].v,
    count: pts.length,
  };
}

export const SPARK_MODES = ['line', 'area', 'bars', 'dots'] as const;
export type SparkMode = (typeof SPARK_MODES)[number];

export type SparkBar = { x: number; y: number; w: number; h: number; v: number; t: number };
export type SparkGeometry = {
  line: string;
  area: string;
  bars: SparkBar[];
  /** the drawn points (x, y in the box) with their values, time ordered */ marks: (Pt & {
    v: number;
    t: number;
  })[];
  last: Pt | null;
  lo: (Pt & { v: number }) | null;
  hi: (Pt & { v: number }) | null;
  domain: [number, number];
};

export type SparkOptions = {
  pad?: number;
  mode?: SparkMode;
  smooth?: boolean;
  from?: number;
  to?: number;
  barWidth?: number;
  zeroBase?: boolean;
};

const EMPTY: SparkGeometry = {
  line: '',
  area: '',
  bars: [],
  marks: [],
  last: null,
  lo: null,
  hi: null,
  domain: [0, 1],
};

/** Everything a sparkline of `pts` needs inside a `w` by `h` box. A flat series is drawn in the middle; one point is a dot; none gives empty paths. */
export function sparkGeometry(
  pts: readonly SeriesPoint[],
  w: number,
  h: number,
  o: SparkOptions = {},
): SparkGeometry {
  if (!pts.length || !(w > 0) || !(h > 0)) return EMPTY;
  const pad = o.pad ?? 3;
  const t0 = o.from ?? pts[0].t;
  const t1 = o.to ?? pts[pts.length - 1].t;
  let lo = Math.min(...pts.map((p) => p.v));
  let hi = Math.max(...pts.map((p) => p.v));
  if (o.zeroBase || o.mode === 'bars') {
    lo = Math.min(0, lo);
    hi = Math.max(0, hi);
  }
  if (hi === lo) {
    lo -= 1;
    hi += 1;
  }
  const room = (hi - lo) * 0.08;
  const y = linearScale(o.zeroBase || o.mode === 'bars' ? lo : lo - room, hi + room, h - pad, pad);
  const x = linearScale(t0, t1 > t0 ? t1 : t0 + 1, pad, w - pad);
  const marks = pts.map((p) => ({
    x: pts.length === 1 ? w / 2 : x(p.t),
    y: y(p.v),
    v: p.v,
    t: p.t,
  }));
  const last = marks[marks.length - 1];
  const loPt = marks.reduce((m, p) => (p.v < m.v ? p : m));
  const hiPt = marks.reduce((m, p) => (p.v > m.v ? p : m));
  const mode: LineMode = o.smooth === false ? 'line' : 'spline';
  const base: SparkGeometry = {
    ...EMPTY,
    marks,
    last: { x: last.x, y: last.y },
    lo: { x: loPt.x, y: loPt.y, v: loPt.v },
    hi: { x: hiPt.x, y: hiPt.y, v: hiPt.v },
    domain: [lo, hi],
  };
  if (o.mode === 'bars') {
    const n = Math.max(4, Math.min(60, Math.floor((w - 2 * pad) / (o.barWidth ?? 6))));
    const span = Math.max(1, t1 - t0);
    const bucket = Math.max(1, Math.ceil(span / n));
    const zero = y(0);
    const bars = bucketize(pts, t0, t0 + bucket * n, bucket, 'mean').flatMap((b, i) => {
      if (b.v === null) return [];
      const gap = (w - 2 * pad) / n;
      const top = y(b.v);
      return [
        {
          x: pad + i * gap + gap * 0.12,
          y: Math.min(top, zero),
          w: gap * 0.76,
          h: Math.max(1, Math.abs(zero - top)),
          v: b.v,
          t: b.t,
        },
      ];
    });
    return { ...base, bars };
  }
  const line = linePath(marks, mode);
  return { ...base, line, area: areaPath(marks, h - pad, mode) };
}

/** Index of the mark nearest to an x position (-1 for none). */
export function nearestMark(marks: readonly Pt[], px: number): number {
  let best = -1;
  let dist = Infinity;
  marks.forEach((m, i) => {
    const d = Math.abs(m.x - px);
    if (d < dist) {
      dist = d;
      best = i;
    }
  });
  return best;
}

/** The tooltip text of a point: its value, then when it was (a clock time inside a day, a date and time beyond). */
export function pointText(t: number, value: string, period: Period, locale?: string): string {
  const d = new Date(t);
  try {
    const when =
      period === 'hour' || period === 'day'
        ? d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
        : d.toLocaleString(locale, {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          });
    return `${value}\n${when}`;
  } catch {
    return `${value}\n${d.toISOString()}`;
  }
}
