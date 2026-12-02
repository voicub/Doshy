// Step-function maths over the history series the Live feature already defines (`Series`: numeric samples, or state changes): segments, time-weighted statistics,
// the share of time a room was occupied, and the value at one instant. A sample holds until the next one, but never longer than `maxHold` (a sensor that went quiet is a
// gap, not a flat line). Pure: no React, no store, no clock.
import {
  isNumeric,
  onIntervals,
  sampleAt,
  type Interval,
  type Series,
} from '@/features/live/domain/stats.utils';

/** A stretch of time during which a numeric series held one value. */
export type Seg = { t0: number; t1: number; v: number };

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;
/** A reading older than this no longer says what the room is like now (unless a metric says otherwise). */
export const DEFAULT_HOLD_MS = 6 * HOUR_MS;

/** The points of a series as numbers; a state that is not a number (unavailable, unknown) is a gap (NaN). */
function points(s: Series | undefined): { t: number[]; v: number[] } {
  if (!s) return { t: [], v: [] };
  if (s.kind === 'num') return { t: s.t, v: s.v };
  const t: number[] = [];
  const v: number[] = [];
  for (const c of s.changes) {
    t.push(c.t);
    v.push(isNumeric(c.s) ? Number(c.s) : NaN);
  }
  return { t, v };
}

/** The numeric series as segments clipped to [from, to]. Gaps (NaN) and the time after `maxHold` are left out. */
export function numSegments(
  s: Series | undefined,
  from: number,
  to: number,
  maxHold = DEFAULT_HOLD_MS,
): Seg[] {
  const { t, v } = points(s);
  const out: Seg[] = [];
  for (let i = 0; i < t.length; i++) {
    if (!Number.isFinite(v[i])) continue;
    const t0 = Math.max(t[i], from);
    const t1 = Math.min(i + 1 < t.length ? t[i + 1] : to, t[i] + maxHold, to);
    if (t1 > t0) out.push({ t0, t1, v: v[i] });
  }
  return out;
}

export type NumStats = {
  mean: number;
  min: number;
  max: number;
  /** Share of [from, to] the series had a value for, 0..1. */
  coverage: number;
  /** Shares of the covered time below the band's low end, above its high end, inside it; 0..1. Absent without a band. */
  below?: number;
  above?: number;
  inside?: number;
  /** Time-weighted integral in value-hours (W gives Wh). */
  integral: number;
};

/** Time-weighted statistics of segments, or null when there is no data at all. */
export function numStats(
  segs: readonly Seg[],
  from: number,
  to: number,
  band?: { lo?: number; hi?: number },
): NumStats | null {
  let ms = 0;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  let below = 0;
  let above = 0;
  for (const g of segs) {
    const d = g.t1 - g.t0;
    if (d <= 0) continue;
    ms += d;
    sum += g.v * d;
    if (g.v < min) min = g.v;
    if (g.v > max) max = g.v;
    if (band?.lo !== undefined && g.v < band.lo) below += d;
    else if (band?.hi !== undefined && g.v > band.hi) above += d;
  }
  if (ms <= 0) return null;
  const base: NumStats = {
    mean: sum / ms,
    min,
    max,
    coverage: Math.min(1, ms / Math.max(1, to - from)),
    integral: sum / HOUR_MS,
  };
  if (!band) return base;
  return { ...base, below: below / ms, above: above / ms, inside: (ms - below - above) / ms };
}

/** States that count as "on" for presence and contact sensors. */
const ON: Record<string, true> = {
  on: true,
  open: true,
  home: true,
  detected: true,
  occupied: true,
  true: true,
  heat: true,
  heating: true,
};
export const isOnState = (s: string): boolean => ON[s.toLowerCase()] === true;

/** Intervals within [from, to] during which a state series was "on" (or a numeric one above zero: a count of people, a power draw). */
export function onSegments(s: Series | undefined, from: number, to: number): Interval[] {
  if (!s) return [];
  if (s.kind === 'state') return onIntervals(s.changes, from, to, isOnState);
  const changes = s.t.map((t, i) => ({ t, s: String(s.v[i]) }));
  return onIntervals(changes, from, to, (x) => Number(x) > 0);
}

/** Overlapping or touching intervals merged, sorted. */
export function unionIntervals(list: readonly Interval[][]): Interval[] {
  const all = list.flat().sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const iv of all) {
    const last = out[out.length - 1];
    if (last && iv.start <= last.end) last.end = Math.max(last.end, iv.end);
    else out.push({ start: iv.start, end: iv.end });
  }
  return out;
}

/** The total length of intervals clipped to [from, to]. */
export function overlapMs(iv: readonly Interval[], from: number, to: number): number {
  let n = 0;
  for (const i of iv) n += Math.max(0, Math.min(i.end, to) - Math.max(i.start, from));
  return n;
}

/** The value a series had at `t`: the last sample at or before it, undefined before the first or when it is a gap. */
export function valueAt(
  s: Series | undefined,
  t: number,
  maxHold = DEFAULT_HOLD_MS,
): number | undefined {
  if (!s) return undefined;
  if (s.kind === 'num') {
    const v = sampleAt(s, t);
    if (v === undefined || !Number.isFinite(v)) return undefined;
    const i = s.t.findLastIndex((x) => x <= t);
    return i >= 0 && t - s.t[i] <= maxHold ? v : undefined;
  }
  let at = -1;
  for (let i = 0; i < s.changes.length && s.changes[i].t <= t; i++) at = i;
  if (at < 0) return undefined;
  const c = s.changes[at];
  return isNumeric(c.s) && t - c.t <= maxHold ? Number(c.s) : undefined;
}

/** The state text a state series had at `t` ('' before its first change). */
export function stateAt(s: Series | undefined, t: number): string {
  if (!s || s.kind !== 'state') return '';
  let out = '';
  for (const c of s.changes) {
    if (c.t > t) break;
    out = c.s;
  }
  return out;
}

/** Was any of these intervals covering `t`? */
export const insideAny = (iv: readonly Interval[], t: number): boolean =>
  iv.some((i) => t >= i.start && t < i.end);
