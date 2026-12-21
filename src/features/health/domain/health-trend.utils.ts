// Trends from a history series: daily buckets, 7 and 30 day averages, min and max, streaks, the resting heart rate drift and heart-rate zones. Pure; the series comes from the
// history layer (`useHistorySeries`) and is never kept. Display only: nothing here judges a number.
import type { Line } from '@/core/utils/trend-line.model';
import { DEFAULT_MAX_HR, HR_ZONE_EDGES } from './health-metrics.constants';
import { dayStart } from './health-summary.utils';
import type { MetricDef } from './health.model';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** The part of a numeric history series these functions read (`NumericSeries` fits). */
export type NumericLike = {
  t: readonly number[];
  v: readonly number[];
  lo?: readonly number[];
  hi?: readonly number[];
  stepMs: number;
};

/** How a metric turns into one number per day: the largest reading (a total since midnight), the mean (a heart rate), or the value held at noon (last night's sleep). */
export type DailyMode = 'max' | 'mean' | 'noon';

export const dailyMode = (def: Pick<MetricDef, 'kind'>): DailyMode =>
  def.kind === 'cumulative' ? 'max' : def.kind === 'duration' ? 'noon' : 'mean';

export type DayBucket = {
  /** Local midnight, ms. */
  start: number;
  /** null when the day has no data. */
  value: number | null;
  lo: number | null;
  hi: number | null;
  /** Readings in the day. */
  n: number;
};

type Opts = { days: number; now: number; tzMin?: number };

/** One bucket per local day, oldest first, the last one being today (partial). */
export function dailyBuckets(
  series: NumericLike | undefined,
  mode: DailyMode,
  { days, now, tzMin }: Opts,
): DayBucket[] {
  const today = dayStart(now, tzMin);
  const out: DayBucket[] = [];
  for (let i = days - 1; i >= 0; i--)
    out.push({
      start: dayStart(today - i * DAY + 12 * HOUR, tzMin),
      value: null,
      lo: null,
      hi: null,
      n: 0,
    });
  if (!series) return out;
  const noonSlack = Math.max(series.stepMs, 6 * HOUR);
  for (const b of out) {
    const end = dayStart(b.start + 36 * HOUR, tzMin);
    const idx: number[] = [];
    series.t.forEach((t, k) => {
      if (t >= b.start && t < end) idx.push(k);
    });
    b.n = idx.length;
    if (!idx.length) continue;
    const vs = idx.map((k) => series.v[k]);
    const hi = idx.map((k) => series.hi?.[k] ?? series.v[k]);
    const lo = idx.map((k) => series.lo?.[k] ?? series.v[k]);
    b.lo = Math.min(...lo);
    b.hi = Math.max(...hi);
    if (mode === 'max') b.value = Math.max(...hi);
    else if (mode === 'mean') b.value = vs.reduce((a, x) => a + x, 0) / vs.length;
    else {
      const noon = b.start + 12 * HOUR;
      const near = idx.reduce(
        (p, k) => (Math.abs(series.t[k] - noon) < Math.abs(series.t[p] - noon) ? k : p),
        idx[0],
      );
      b.value = Math.abs(series.t[near] - noon) <= noonSlack ? series.v[near] : null;
    }
  }
  return out;
}

export type WindowStats = {
  mean: number | null;
  min: number | null;
  max: number | null;
  days: number;
  latest: number | null;
};

/** Average, lowest and highest of the days that have data, over the last `last` buckets (7 or 30). `latest` is the newest day with data. */
export function windowStats(buckets: readonly DayBucket[], last: number): WindowStats {
  const w = buckets.slice(-last).filter((b) => b.value !== null);
  const values = w.map((b) => b.value as number);
  if (!values.length) return { mean: null, min: null, max: null, days: 0, latest: null };
  return {
    mean: values.reduce((a, x) => a + x, 0) / values.length,
    min: Math.min(...values),
    max: Math.max(...values),
    days: values.length,
    latest: values[values.length - 1],
  };
}

export type Streak = { current: number; best: number };

/** Days in a row that met the goal. Today is not held against the streak until it is over: a streak that reached yesterday still counts while today is in progress. */
export function goalStreak(buckets: readonly DayBucket[], goal: number): Streak {
  let best = 0;
  let run = 0;
  for (const b of buckets) {
    run = b.value !== null && b.value >= goal ? run + 1 : 0;
    best = Math.max(best, run);
  }
  let current = 0;
  const last = buckets.length - 1;
  for (let i = last; i >= 0; i--) {
    const v = buckets[i].value;
    const ok = v !== null && v >= goal;
    if (ok) current++;
    else if (i === last) continue;
    else break;
  }
  return { current, best };
}

export type Drift = {
  first: number | null;
  last: number | null;
  delta: number | null;
  direction: 'up' | 'down' | 'steady' | null;
};

/** Mean of the first and of the last third of the days with data, and the change between them. `steady` while the change is under `epsilon`. Wording is for the panel: say "up", "down", "steady". */
export function drift(buckets: readonly DayBucket[], epsilon: number): Drift {
  const values = buckets.filter((b) => b.value !== null).map((b) => b.value as number);
  if (values.length < 4) return { first: null, last: null, delta: null, direction: null };
  const n = Math.max(1, Math.floor(values.length / 3));
  const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;
  const first = mean(values.slice(0, n));
  const last = mean(values.slice(-n));
  const delta = last - first;
  return {
    first,
    last,
    delta,
    direction: Math.abs(delta) < epsilon ? 'steady' : delta > 0 ? 'up' : 'down',
  };
}

/** A series as the plain line a sparkline draws, at most `max` points (every k-th kept, the newest always). */
export function toLine(series: NumericLike | undefined, max = 48): Line {
  if (!series || !series.t.length) return { t: [], v: [] };
  const k = Math.max(1, Math.ceil(series.t.length / max));
  const t: number[] = [];
  const v: number[] = [];
  for (let i = 0; i < series.t.length; i += k) {
    t.push(series.t[i]);
    v.push(series.v[i]);
  }
  const lastI = series.t.length - 1;
  if (t[t.length - 1] !== series.t[lastI]) {
    t.push(series.t[lastI]);
    v.push(series.v[lastI]);
  }
  return { t, v };
}

export type ZoneTime = { ms: number[]; share: number[]; total: number };

/** Time spent in each heart-rate band (five bands from `HR_ZONE_EDGES`, a share of `maxHr`): every bucket of the series holds `stepMs`. A display of where the day went, not a score. */
export function heartZones(series: NumericLike | undefined, maxHr = DEFAULT_MAX_HR): ZoneTime {
  const ms = [0, 0, 0, 0, 0];
  if (series)
    for (const v of series.v) {
      const share = v / maxHr;
      const z = HR_ZONE_EDGES.filter((e) => share >= e).length;
      ms[z] += series.stepMs;
    }
  const total = ms.reduce((a, x) => a + x, 0);
  return { ms, share: ms.map((x) => (total ? x / total : 0)), total };
}
