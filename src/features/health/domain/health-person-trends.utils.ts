// A person's trends from the history series of their entities: each series converted to the base unit of its metric, then daily buckets, 7 and 30 day statistics, goal streaks,
// the resting heart rate drift and a thin line for the sparkline. Pure: the series come from the history layer and are never kept.
import type { Line } from '@/core/utils/trend-line.model';
import { METRIC_BY_ID } from './health-metrics.constants';
import { goalOf } from './health-summary.utils';
import { asPercent, toBase } from './health-units.utils';
import {
  dailyBuckets,
  dailyMode,
  drift,
  goalStreak,
  heartZones,
  toLine,
  windowStats,
  type DayBucket,
  type Drift,
  type NumericLike,
  type Streak,
  type WindowStats,
  type ZoneTime,
} from './health-trend.utils';
import type { HealthGoals, MetricId, PersonHealth } from './health.model';

/** What the history layer answers per entity (`EntitySeries` fits): a numeric series carries its unit. */
export type SeriesLike = (NumericLike & { kind: 'numeric'; unit?: string }) | { kind: 'state' };

export type MetricTrend = {
  metric: MetricId;
  /** `days` local days, oldest first, today last. */
  buckets: DayBucket[];
  week: WindowStats;
  month: WindowStats;
  /** Goal streak, for metrics with a goal. */
  streak: Streak | null;
  /** Change between the first and last third of the window, for the metrics where it is worth saying. */
  drift: Drift | null;
  /** The last 24 hours, thinned, for a sparkline. */
  line: Line;
  /** Lowest and highest reading of the last 24 hours (heart rate range); null when the series has none there. */
  range24h: [number, number] | null;
  /** Mean of the last 24 hours. */
  mean24h: number | null;
  /** Time in each heart-rate band over the last 24 hours (heart rate only). */
  zones: ZoneTime | null;
};

type Opts = { now: number; days?: number; tzMin?: number; maxHr?: number };
const DAY = 86_400_000;

/** Values of a numeric series in the metric's base unit; null when its unit cannot be read (a series in an unknown unit is dropped, never guessed). */
export function convertSeries(
  metric: MetricId,
  s: NumericLike & { unit?: string },
  fallbackUnit?: string,
): NumericLike | null {
  const def = METRIC_BY_ID[metric];
  const unit = s.unit ?? fallbackUnit;
  const conv = (xs: readonly number[] | undefined): number[] | null => {
    if (!xs) return [];
    const out: number[] = [];
    for (const x of xs) {
      const b = toBase(def.base, def.base === 'pct' ? asPercent(x) : x, unit);
      if (b === null) return null;
      out.push(b);
    }
    return out;
  };
  const v = conv(s.v);
  const lo = conv(s.lo);
  const hi = conv(s.hi);
  return v && lo && hi ? { t: s.t, v, lo, hi, stepMs: s.stepMs } : null;
}

/** Trends for every metric of this person that has a numeric history. `series` is keyed by entity id. */
export function personTrends(
  health: PersonHealth,
  series: Readonly<Record<string, SeriesLike | undefined>>,
  goals: HealthGoals,
  { now, days = 30, tzMin, maxHr }: Opts,
): Partial<Record<MetricId, MetricTrend>> {
  const out: Partial<Record<MetricId, MetricTrend>> = {};
  for (const m of Object.values(health.metrics)) {
    const s = m && series[m.entity];
    if (!m || !s || s.kind !== 'numeric') continue;
    const conv = convertSeries(m.metric, s, m.unit);
    if (!conv) continue;
    const def = METRIC_BY_ID[m.metric];
    const buckets = dailyBuckets(conv, dailyMode(def), { days, now, tzMin });
    const goal = goalOf(m.metric, goals, {});
    const recent = Array.from(conv.t.keys()).filter(
      (i) => conv.t[i] >= now - DAY && conv.t[i] <= now,
    );
    const lo = recent.map((i) => conv.lo?.[i] ?? conv.v[i]);
    const hi = recent.map((i) => conv.hi?.[i] ?? conv.v[i]);
    const slice: NumericLike = {
      t: recent.map((i) => conv.t[i]),
      v: recent.map((i) => conv.v[i]),
      stepMs: conv.stepMs,
    };
    out[m.metric] = {
      metric: m.metric,
      buckets,
      week: windowStats(buckets, 7),
      month: windowStats(buckets, 30),
      streak: goal && def.kind !== 'instant' ? goalStreak(buckets, goal.goal) : null,
      drift:
        m.metric === 'resting_heart_rate' || m.metric === 'weight' || m.metric === 'hrv'
          ? drift(buckets, m.metric === 'weight' ? 0.5 : 2)
          : null,
      line: toLine(slice, 48),
      range24h: recent.length ? [Math.min(...lo), Math.max(...hi)] : null,
      mean24h: recent.length ? slice.v.reduce((a, x) => a + x, 0) / slice.v.length : null,
      zones: m.metric === 'heart_rate' && recent.length ? heartZones(slice, maxHr) : null,
    };
  }
  return out;
}

/** The entities worth asking the history layer for: those of the trend metrics that have a reading. At most one per metric. */
export const TREND_METRICS: readonly MetricId[] = [
  'steps',
  'active_energy',
  'heart_rate',
  'resting_heart_rate',
  'hrv',
  'sleep',
  'weight',
  'spo2',
];

export function trendEntities(
  people: readonly PersonHealth[],
  available: (entity: string) => boolean,
): string[] {
  const ids = new Set<string>();
  for (const p of people)
    for (const id of TREND_METRICS) {
      const m = p.metrics[id];
      if (m && available(m.entity)) ids.add(m.entity);
    }
  return [...ids];
}
