// Chart geometry for the mobile dashboards' graph, gauge, stat and sparkline cards (docs/mobile.md). Pure: scales, ticks, downsampling, SVG path strings, stacking,
// nearest-point lookup for the scrub and gauge arcs. No React, no DOM. The hand-written SVG in src/features/mobile/presentation/charts draws what is computed here.
import { timeTicks } from '@/features/live/domain/stats.utils';
export { niceTicks, timeTicks, minMaxAvg } from '@/features/live/domain/stats.utils';

export type Pt = { x: number; y: number };

/** The most points a chart draws per series: more only costs a Raspberry Pi frames and the eye cannot tell. */
export const MAX_DRAW_POINTS = 120;

const r1 = (n: number): string => String(Math.round(n * 10) / 10);

/** Two readings share a y axis when their units match; a thermostat's bare degree sign counts as the same as °C and °F (Home Assistant gives it no unit of its own). */
export const sameUnit = (a: string, b: string): boolean =>
  a === b || (a.startsWith('°') && b.startsWith('°') && (a === '°' || b === '°'));

// ---- scales ----------------------------------------------------------------------------------------------------------------

export type Scale = { (v: number): number; invert: (p: number) => number };

/** Maps `[d0, d1]` to `[r0, r1]` linearly (times are numbers too, so this is the time scale as well). A flat domain maps to the middle of the range. */
export function linearScale(d0: number, d1: number, r0: number, r1: number): Scale {
  const span = d1 - d0;
  const f = (v: number) => (span === 0 ? (r0 + r1) / 2 : r0 + ((v - d0) / span) * (r1 - r0));
  f.invert = (p: number) => (r1 === r0 ? d0 : d0 + ((p - r0) / (r1 - r0)) * span);
  return f;
}

const DAY_MS = 86_400_000;
const DAY_STEPS = [1, 2, 3, 7, 14];

/**
 * A tick's words: 1200 -> "1.2k" so a narrow phone chart keeps its plot, but only while the ticks are far enough apart for that to stay exact
 * (a pressure axis 995, 1000, 1005 must not read "1k, 1k, 1k").
 */
export function tickLabel(n: number, step = Infinity): string {
  const a = Math.abs(n);
  if (a >= 10_000 && step >= 1000) return `${Math.round(n / 1000)}k`;
  if (a >= 1000 && step >= 100) return `${Math.round(n / 100) / 10}k`;
  return String(Math.round(n * 100) / 100);
}

/** About `count` time ticks for the x axis: local clock times for spans up to 4 days (`timeTicks`), local midnights every 1, 2, 3, 7 or 14 days beyond (a month must not print 30 labels). */
export function axisTicks(from: number, to: number, count = 5): number[] {
  if (to - from <= 4 * DAY_MS) return timeTicks(from, to, count);
  const step = DAY_STEPS.find((d) => (to - from) / (d * DAY_MS) <= count + 1) ?? 14;
  const day = new Date(from);
  day.setHours(0, 0, 0, 0);
  const out: number[] = [];
  for (
    let d = new Date(day.getFullYear(), day.getMonth(), day.getDate() + step);
    d.getTime() <= to;
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + step)
  )
    out.push(d.getTime());
  return out;
}

// ---- downsampling ----------------------------------------------------------------------------------------------------------

const area2 = (a: Pt, b: Pt, c: Pt) =>
  Math.abs((a.x - c.x) * (b.y - a.y) - (a.x - b.x) * (c.y - a.y));

/** Largest-Triangle-Three-Buckets: keeps the first and last point and, per bucket, the point that bends the picture most (peaks survive, unlike averaging). */
export function lttb(points: readonly Pt[], threshold: number): Pt[] {
  const n = points.length;
  if (threshold >= n || threshold < 3) return points.slice();
  const out: Pt[] = [points[0]];
  const every = (n - 2) / (threshold - 2);
  let a = 0;
  for (let i = 0; i < threshold - 2; i++) {
    const from = Math.floor((i + 1) * every) + 1;
    const to = Math.min(Math.floor((i + 2) * every) + 1, n);
    let ax = 0;
    let ay = 0;
    for (let k = from; k < to; k++) {
      ax += points[k].x;
      ay += points[k].y;
    }
    const avg: Pt = { x: ax / (to - from), y: ay / (to - from) };
    const lo = Math.floor(i * every) + 1;
    let best = lo;
    let bestArea = -1;
    for (let k = lo; k < from; k++) {
      const s = area2(points[a], points[k], avg);
      if (s > bestArea) {
        bestArea = s;
        best = k;
      }
    }
    out.push(points[best]);
    a = best;
  }
  out.push(points[n - 1]);
  return out;
}

/** Parallel time and value arrays as points, downsampled to at most `max` (default MAX_DRAW_POINTS). */
export function downsample(
  t: readonly number[],
  v: readonly number[],
  max = MAX_DRAW_POINTS,
): Pt[] {
  const n = Math.min(t.length, v.length);
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++)
    if (Number.isFinite(t[i]) && Number.isFinite(v[i])) pts.push({ x: t[i], y: v[i] });
  return lttb(pts, max);
}

// ---- paths -----------------------------------------------------------------------------------------------------------------

/** Points strictly increasing in x (a path through equal x would divide by zero and a chart has no use for it). */
const increasing = (pts: readonly Pt[]): Pt[] =>
  pts.filter((p, i) => i === 0 || p.x > pts[i - 1].x);

/** Fritsch-Carlson tangents: a monotone curve never overshoots its data (a smoothed 0..1 light level stays within 0..1). */
function tangents(pts: readonly Pt[]): number[] {
  const n = pts.length;
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) m.push((pts[i + 1].y - pts[i].y) / (pts[i + 1].x - pts[i].x));
  const t = pts.map((_, i) =>
    i === 0 ? m[0] : i === n - 1 ? m[n - 2] : m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2,
  );
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / m[i];
    const b = t[i + 1] / m[i];
    const s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      t[i] = k * a * m[i];
      t[i + 1] = k * b * m[i];
    }
  }
  return t;
}

/** One continuous stroke through `pts`: straight pieces, or a monotone curve with `smooth`. "" for no points; a single point is a tiny dot-length line. */
export function linePath(input: readonly Pt[], smooth = false): string {
  const pts = increasing(input);
  if (!pts.length) return '';
  const head = `M${r1(pts[0].x)} ${r1(pts[0].y)}`;
  if (pts.length === 1) return `${head}h0.01`;
  if (!smooth || pts.length === 2)
    return (
      head +
      pts
        .slice(1)
        .map((p) => `L${r1(p.x)} ${r1(p.y)}`)
        .join('')
    );
  const t = tangents(pts);
  let d = head;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = (b.x - a.x) / 3;
    d += `C${r1(a.x + dx)} ${r1(a.y + t[i] * dx)} ${r1(b.x - dx)} ${r1(b.y - t[i + 1] * dx)} ${r1(b.x)} ${r1(b.y)}`;
  }
  return d;
}

/** A value holds until the next sample (a switch, a thermostat set point): horizontal then vertical. */
export function stepPath(input: readonly Pt[]): string {
  const pts = increasing(input);
  if (!pts.length) return '';
  let d = `M${r1(pts[0].x)} ${r1(pts[0].y)}`;
  for (let i = 1; i < pts.length; i++) d += `H${r1(pts[i].x)}V${r1(pts[i].y)}`;
  return pts.length === 1 ? `${d}h0.01` : d;
}

/** The stroke closed down to `base` (a y in the same space) so it can be filled; `top` is the line or step path of the same points. */
export function areaPath(
  input: readonly Pt[],
  base: number,
  kind: { smooth?: boolean; steps?: boolean } = {},
): string {
  const pts = increasing(input);
  if (pts.length < 2) return '';
  const top = kind.steps ? stepPath(pts) : linePath(pts, kind.smooth);
  return `${top}L${r1(pts[pts.length - 1].x)} ${r1(base)}L${r1(pts[0].x)} ${r1(base)}Z`;
}

/** The band between two curves sharing x (a stacked layer): `lower` runs back right to left. */
export function bandPath(upper: readonly Pt[], lower: readonly Pt[], steps = false): string {
  const up = increasing(upper);
  const lo = increasing(lower);
  if (up.length < 2 || lo.length < 2) return '';
  const back = lo.slice().reverse();
  const line = (pts: Pt[]) =>
    steps
      ? pts
          .slice(1)
          .map((p) => `H${r1(p.x)}V${r1(p.y)}`)
          .join('')
      : pts
          .slice(1)
          .map((p) => `L${r1(p.x)} ${r1(p.y)}`)
          .join('');
  return `M${r1(up[0].x)} ${r1(up[0].y)}${line(up)}L${r1(back[0].x)} ${r1(back[0].y)}${line(back)}Z`;
}

// ---- several series on one axis --------------------------------------------------------------------------------------------

/** A value at time `x` between samples: `linear` joins them, `hold` keeps the previous one (a step). Before the first sample: undefined. */
export function valueAt(
  t: readonly number[],
  v: readonly number[],
  x: number,
  mode: 'linear' | 'hold' = 'linear',
): number | undefined {
  const n = Math.min(t.length, v.length);
  if (!n || x < t[0]) return undefined;
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (t[mid] <= x) lo = mid;
    else hi = mid - 1;
  }
  if (mode === 'hold' || lo === n - 1 || t[lo + 1] === t[lo]) return v[lo];
  return v[lo] + ((v[lo + 1] - v[lo]) * (x - t[lo])) / (t[lo + 1] - t[lo]);
}

/** `n` evenly spaced times from `from` to `to` (n >= 2). */
export const timeGrid = (from: number, to: number, n: number): number[] =>
  Array.from({ length: Math.max(2, n) }, (_, i) => from + ((to - from) * i) / (Math.max(2, n) - 1));

/** Several series sampled on one shared time grid (a series has no value before its first sample: 0, so a late-starting layer does not break the stack). */
export function alignOnGrid(
  series: readonly { t: readonly number[]; v: readonly number[] }[],
  grid: readonly number[],
  mode: 'linear' | 'hold' = 'linear',
): number[][] {
  return series.map((s) => grid.map((x) => valueAt(s.t, s.v, x, mode) ?? 0));
}

/** Stacked layers: layer k runs from the sum of layers 0..k-1 to the sum through k. Negative values are clamped to 0 (a stack of powers does not go below the axis). */
export function stackLayers(
  columns: readonly (readonly number[])[],
): { y0: number[]; y1: number[] }[] {
  const n = columns[0]?.length ?? 0;
  const acc = new Array<number>(n).fill(0);
  return columns.map((col) => {
    const y0 = acc.slice();
    for (let i = 0; i < n; i++) acc[i] += Math.max(0, col[i] ?? 0);
    return { y0, y1: acc.slice() };
  });
}

/** Index of the entry of the sorted `xs` nearest to `x` (the scrub snaps to real samples). -1 for an empty list. */
export function nearestIndex(xs: readonly number[], x: number): number {
  if (!xs.length) return -1;
  let lo = 0;
  let hi = xs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && x - xs[lo - 1] <= xs[lo] - x ? lo - 1 : lo;
}

/** The value range a chart's y axis must cover: the data (or stack top), with `zero` forcing 0 into view (bars and areas read as sizes from the baseline). */
export function yDomain(values: readonly number[], zero: boolean): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values)
    if (Number.isFinite(v)) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  if (lo > hi) return [0, 1];
  if (zero) {
    lo = Math.min(lo, 0);
    hi = Math.max(hi, 0);
  }
  return [lo, hi];
}

/** Rising, falling or steady over the series: the change from the first to the last value, against `flatBelow` (a share of the series' own range, default 5%). */
export function trendOf(v: readonly number[], flatBelow = 0.05): 'up' | 'down' | 'flat' {
  if (v.length < 2) return 'flat';
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  const change = v[v.length - 1] - v[0];
  if (hi === lo || Math.abs(change) < (hi - lo) * flatBelow || Math.abs(change) < 1e-9)
    return 'flat';
  return change > 0 ? 'up' : 'down';
}

// ---- gauges ----------------------------------------------------------------------------------------------------------------

/** Where `v` sits between `min` and `max`, 0..1 (clamped; a flat or inverted range reads 0). */
export const fraction = (v: number, min: number, max: number): number =>
  max > min && Number.isFinite(v) ? Math.min(1, Math.max(0, (v - min) / (max - min))) : 0;

/** Which zone a fraction falls in: 0 below `lowPct` percent of the range, 2 from `highPct`, else 1. */
export const zoneOf = (frac: number, lowPct: number, highPct: number): 0 | 1 | 2 =>
  frac * 100 < lowPct ? 0 : frac * 100 >= highPct ? 2 : 1;

/** Angles are degrees clockwise from 12 o'clock. The arc gauge is the usual three-quarter dial open at the bottom. */
export const ARC_SWEEP = { start: -120, end: 120 } as const;

export const polar = (cx: number, cy: number, r: number, deg: number): Pt => {
  const a = (deg * Math.PI) / 180;
  return { x: cx + r * Math.sin(a), y: cy - r * Math.cos(a) };
};

/** An SVG arc from angle `a0` to `a1` (clockwise). A full turn is cut a hair short: a path cannot start and end on one point and still draw. */
export function arcPath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const end = Math.min(a1, a0 + 359.9);
  if (end <= a0) return '';
  const s = polar(cx, cy, r, a0);
  const e = polar(cx, cy, r, end);
  return `M${r1(s.x)} ${r1(s.y)}A${r1(r)} ${r1(r)} 0 ${end - a0 > 180 ? 1 : 0} 1 ${r1(e.x)} ${r1(e.y)}`;
}
