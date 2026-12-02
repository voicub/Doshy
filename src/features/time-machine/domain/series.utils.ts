// The history data layer, the reading side: value or state of a series at an instant, aggregates over a window, a coarser resampling. Pure.
import type { EntitySeries, NumericSeries, StateSeries } from './series.model';

/** Index of the last entry at or before `t` in an ascending list; -1 before the first. Binary search. */
export function lastAtOrBefore(times: readonly number[], t: number): number {
  let lo = 0;
  let hi = times.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/** Is `t` inside one of the series' gaps (no data there)? */
export const inGap = (s: NumericSeries, t: number): boolean =>
  s.gaps.some(([a, b]) => t >= a && t < b);

/**
 * The reading at `t`: undefined inside a gap, before the first bucket or after the last bucket's end. Between two buckets that are at most 1.5 steps apart it
 * interpolates linearly (a smooth curve); beyond that it holds the earlier one (a sensor that reports once an hour is a step, not a ramp).
 */
export function valueAt(s: NumericSeries, t: number): number | undefined {
  if (!s.t.length || inGap(s, t)) return undefined;
  const i = lastAtOrBefore(s.t, t);
  if (i < 0) return t >= s.t[0] - s.stepMs / 2 ? s.v[0] : undefined;
  if (i === s.t.length - 1) return t <= s.t[i] + s.stepMs / 2 ? s.v[i] : undefined;
  const span = s.t[i + 1] - s.t[i];
  if (span > s.stepMs * 1.5) return t < s.t[i] + s.stepMs / 2 ? s.v[i] : undefined;
  const k = (t - s.t[i]) / span;
  return s.v[i] + (s.v[i + 1] - s.v[i]) * k;
}

/** What a state series said at `t`: the last change at or before it; undefined before the first change. */
export function stateOf(s: StateSeries, t: number): string | undefined {
  const i = lastAtOrBefore(s.t, t);
  return i < 0 ? undefined : s.s[i];
}

/** One series read at `t`: a number for numeric ones, the word for state ones. */
export function readAt(s: EntitySeries, t: number): number | string | undefined {
  return s.kind === 'numeric' ? valueAt(s, t) : stateOf(s, t);
}

export type Aggregate = {
  mean: number;
  min: number;
  max: number;
  /** Share of the window [a, b] that has data, 0..1. */
  coverage: number;
};

/** Mean (weighted by how much of each bucket falls inside), lowest and highest reading and the data coverage over [a, b]; null when there is no data at all. */
export function aggregate(s: NumericSeries, a: number, b: number): Aggregate | null {
  if (b <= a) return null;
  let sum = 0;
  let w = 0;
  let min = Infinity;
  let max = -Infinity;
  const h = s.stepMs / 2;
  for (let i = Math.max(0, lastAtOrBefore(s.t, a - h)); i < s.t.length && s.t[i] - h < b; i++) {
    const lo = Math.max(a, s.t[i] - h);
    const hi = Math.min(b, s.t[i] + h);
    if (hi <= lo) continue;
    sum += s.v[i] * (hi - lo);
    w += hi - lo;
    min = Math.min(min, s.lo[i]);
    max = Math.max(max, s.hi[i]);
  }
  return w > 0 ? { mean: sum / w, min, max, coverage: Math.min(1, w / (b - a)) } : null;
}

/** The series cut into equal windows of `bucketMs` from `from`: one aggregate per window (null where there is no data). For hour-by-day matrices and heat strips. */
export function resampleSeries(
  s: NumericSeries,
  from: number,
  to: number,
  bucketMs: number,
): (Aggregate | null)[] {
  const out: (Aggregate | null)[] = [];
  if (bucketMs <= 0) return out;
  for (let a = from; a < to && out.length < 5000; a += bucketMs)
    out.push(aggregate(s, a, Math.min(to, a + bucketMs)));
  return out;
}

/** Share of [a, b] a state series spent in a state `on` says yes to (0..1); the state before the first change counts as "off". */
export function timeShare(
  s: StateSeries,
  a: number,
  b: number,
  on: (state: string) => boolean,
): number {
  if (b <= a) return 0;
  let acc = 0;
  for (let i = 0; i < s.t.length; i++) {
    if (!on(s.s[i])) continue;
    const lo = Math.max(a, s.t[i]);
    const hi = Math.min(b, i + 1 < s.t.length ? s.t[i + 1] : b);
    if (hi > lo) acc += hi - lo;
  }
  return acc / (b - a);
}

/** What a series offers for a range, in plain words ("every change", "5 minute averages", "hourly averages (long-term statistics)"); for the time bar and the layer legends. */
export function resolutionLabel(s: EntitySeries): string {
  if (s.kind === 'state') return 'every change';
  const min = Math.round(s.stepMs / 60_000);
  const step =
    min < 60
      ? `${Math.max(1, min)} minute`
      : min % 1440 === 0
        ? `${min / 1440} day`
        : `${Math.round(min / 60)} hour`;
  if (s.source === 'statistics') return `${step} averages (long-term statistics)`;
  if (s.source === 'mixed') return `${step} averages (older part from long-term statistics)`;
  return `${step} averages`;
}
