import {
  dailyBuckets,
  dailyMode,
  goalStreak,
  METRIC_BY_ID,
  toBase,
  windowStats,
  type DayBucket,
  type MetricId,
  type NumericLike,
  type UnitSystem,
} from '@/features/lovelace/domain/health.adapter';
import { sparkGeometry } from '@/features/lovelace/domain/lovelace-gauge-trend.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import { baseText } from '@/features/lovelace/domain/lovelace-health-model.utils';
import { medianStep } from '@/features/lovelace/domain/lovelace-series.utils';

// The trend and sleep-week plates of the health card: Home Assistant's history of one entity (raw readings), converted to the metric's base unit, folded into one value per local day
// with the shared health trend maths, and laid out as bars (totals and nights) or a line (readings) in a box. Pure; nothing here is kept. A hidden person gets no plot at all.

export const TREND_DAYS = { week: 7, month: 30 } as const;
export type TrendPeriod = keyof typeof TREND_DAYS;

/** `frac` is the share of the plot height (0..1); `label` the weekday letter that goes under a bar */
export type PlotBar = {
  /** false: the day has no reading (a gap in the row) */
  has: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  frac: number;
  day: number;
  text: string;
  today: boolean;
  label: string;
};

export type TrendView = {
  metric: MetricId;
  label: string;
  entity: string;
  kind: 'bars' | 'line';
  /** days with data in the period */
  days: number;
  /** "Average 6,412", "Highest 9,120", "Lowest 3,004": calm facts for the foot of the plate */
  avg: string;
  lo: string;
  hi: string;
  /** goal days in a row, only for a metric with a goal */
  streak: { current: number; best: number } | null;
  w: number;
  h: number;
  bars: PlotBar[];
  line: string;
  area: string;
  /** y of the goal line in the box, when it fits */
  goalY: number | null;
};

const PLOT_W = 240;
const PAD = 3;

/** The weekday letter under a bar (shown for a week only: a month is too narrow). */
const dayLabel = (ms: number, locale?: string): string => {
  try {
    return new Date(ms).toLocaleDateString(locale, { weekday: 'narrow' });
  } catch {
    return '';
  }
};

/** Readings of Home Assistant in the metric's base unit; a reading the unit cannot convert is dropped. */
export function baseSeries(
  metric: MetricId,
  points: readonly SeriesPoint[],
  unit: string | undefined,
): NumericLike {
  const def = METRIC_BY_ID[metric];
  const t: number[] = [];
  const v: number[] = [];
  for (const p of points) {
    const b = toBase(def.base, p.v, unit);
    if (b === null) continue;
    t.push(p.t);
    v.push(b);
  }
  return { t, v, stepMs: medianStep(points) || 3_600_000 };
}

function barsOf(
  buckets: readonly DayBucket[],
  top: number,
  w: number,
  h: number,
  o: { metric: MetricId; system: UnitSystem; locale?: string },
): PlotBar[] {
  const n = buckets.length;
  const slot = (w - 2 * PAD) / n;
  const room = h - 2 * PAD;
  return buckets.map((b, i) => {
    const frac = b.value === null ? 0 : Math.min(1, b.value / top);
    const bh = b.value === null ? 0 : Math.max(2, frac * room);
    return {
      x: PAD + i * slot + slot * 0.15,
      y: PAD + room - bh,
      w: slot * 0.7,
      h: bh,
      frac,
      day: b.start,
      text: b.value === null ? '' : baseText(o.metric, b.value, o.system),
      today: i === n - 1,
      label: dayLabel(b.start, o.locale),
      has: b.value !== null,
    };
  });
}

export type TrendInput = {
  metric: MetricId;
  entity: string;
  points: readonly SeriesPoint[];
  /** `unit_of_measurement` of the entity, as Home Assistant reports it */
  unit: string | undefined;
  period: TrendPeriod;
  system: UnitSystem;
  now: number;
  /** goal in base units, for the goal line and the streak */
  goal?: number;
  height: number;
  locale?: string;
};

/** One metric over a week or a month, ready to draw. */
export function trendOf(inp: TrendInput): TrendView {
  const def = METRIC_BY_ID[inp.metric];
  const days = TREND_DAYS[inp.period];
  const series = baseSeries(inp.metric, inp.points, inp.unit);
  const mode = dailyMode(def);
  const buckets = dailyBuckets(series, mode, { days, now: inp.now });
  // today is still adding up (a total since midnight): it is drawn, but not counted as a low day
  const counted = mode === 'max' && buckets.length > 1 ? buckets.slice(0, -1) : buckets;
  const stats = windowStats(counted, days);
  const kind = mode === 'mean' ? 'line' : 'bars';
  const w = PLOT_W;
  const h = Math.max(32, Math.min(200, inp.height));
  const say = (v: number | null): string => (v === null ? '' : baseText(inp.metric, v, inp.system));
  const base = {
    metric: inp.metric,
    label: def.label,
    entity: inp.entity,
    kind,
    days: stats.days,
    avg: say(stats.mean),
    lo: say(stats.min),
    hi: say(stats.max),
    streak: inp.goal && kind === 'bars' ? goalStreak(buckets, inp.goal) : null,
    w,
    h,
  } as const;
  if (kind === 'bars') {
    const top = Math.max(stats.max ?? 0, inp.goal ?? 0, 1);
    const room = h - 2 * PAD;
    const goalY = inp.goal && stats.days ? PAD + room - Math.min(1, inp.goal / top) * room : null;
    return {
      ...base,
      bars: barsOf(buckets, top, w, h, {
        metric: inp.metric,
        system: inp.system,
        locale: inp.locale,
      }),
      line: '',
      area: '',
      goalY,
    };
  }
  const pts = buckets.flatMap((b) => (b.value === null ? [] : [{ t: b.start, v: b.value }]));
  const geo = sparkGeometry(pts, w, h, {
    mode: 'area',
    pad: PAD,
    from: buckets[0]?.start,
    to: buckets[buckets.length - 1]?.start,
  });
  return { ...base, bars: [], line: geo.line, area: geo.area, goalY: null };
}
