import { parseDateText } from '@/features/lovelace/domain/lovelace-time.utils';
import { isRecord } from '@/core/utils/guards.utils';
import type { LineMode } from '@/features/lovelace/domain/lovelace-chart-math.utils';
import {
  PERIODS,
  type Period,
  type StatField,
} from '@/features/lovelace/domain/lovelace-series.utils';

// The chart card's configuration read into a plan: which series, what shape each one draws, which axis, where the data comes from. Pure: a config object in, plain data out. A
// malformed row is skipped, never thrown on (the validator already told the person what to fix).

export const CHART_TYPES = [
  'line',
  'area',
  'step',
  'spline',
  'bar',
  'stacked_bar',
  'stacked_area',
  'grouped_bar',
  'scatter',
] as const;
export type ChartType = (typeof CHART_TYPES)[number];
/** What one series can be drawn as (`type` of a series row). */
export const SERIES_KINDS = ['line', 'area', 'step', 'spline', 'bar', 'scatter'] as const;
export type SeriesKind = (typeof SERIES_KINDS)[number];
export const SOURCES = ['auto', 'history', 'statistics'] as const;
export type ChartSource = (typeof SOURCES)[number];
export const AGGREGATES = ['mean', 'min', 'max', 'sum', 'change', 'last'] as const;
export type ChartAggregate = (typeof AGGREGATES)[number];
export const AXES = ['auto', 'left', 'right'] as const;
export type AxisChoice = (typeof AXES)[number];
export type AxisId = 'left' | 'right';
export type Shape = 'line' | 'area' | 'bar' | 'scatter';
export const DOWNSAMPLES = ['lttb', 'minmax', 'none'] as const;
export type DownsampleMode = (typeof DOWNSAMPLES)[number];
export const MARKER_MODES = ['none', 'last', 'all'] as const;
export type MarkerMode = (typeof MARKER_MODES)[number];
export const VALUE_LABELS = ['none', 'last', 'extremes'] as const;
export type ValueLabelMode = (typeof VALUE_LABELS)[number];

export const MAX_SERIES = 12;

export type SeriesPlan = {
  /** stable identity of the row: its index */ key: string;
  index: number;
  entity: string;
  name?: string;
  shape: Shape;
  mode: LineMode;
  axis: AxisChoice;
  color?: string;
  width?: number;
  dash?: string;
  fill?: number;
  gradient?: boolean;
  glow?: number;
  opacity?: number;
  attribute?: string;
  aggregate?: ChartAggregate;
  unit?: string;
  hidden: boolean;
  marker?: boolean;
  band: boolean;
};

export type ChartLook = { stacked: boolean; shape: Shape; mode: LineMode };

const oneOf = <T extends string>(list: readonly T[], v: unknown): T | undefined =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : undefined;
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;
const text = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim() : undefined;
const bool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);

/** The chart-wide type as shape, line mode and stacking: `stacked_bar` is bars with `stacked`, `smooth` turns straight lines into splines. */
export function chartLook(type: unknown, stacked: unknown, smooth: unknown): ChartLook {
  const t = oneOf(CHART_TYPES, type) ?? 'area';
  const isStacked =
    t !== 'grouped_bar' && (t === 'stacked_bar' || t === 'stacked_area' || stacked === true);
  const mode: LineMode =
    t === 'step' ? 'step' : t === 'spline' || smooth === true ? 'spline' : 'line';
  if (t === 'bar' || t === 'stacked_bar' || t === 'grouped_bar')
    return { stacked: isStacked, shape: 'bar', mode };
  if (t === 'scatter') return { stacked: isStacked, shape: 'scatter', mode };
  return {
    stacked: isStacked,
    shape: t === 'area' || t === 'stacked_area' ? 'area' : 'line',
    mode,
  };
}

/** What a series row draws: its own `type`, else the chart's. `smooth` applies to lines and areas without an explicit stepped or spline type. */
export function seriesShape(
  kind: unknown,
  chart: ChartLook,
  smooth: boolean,
): { shape: Shape; mode: LineMode } {
  const k = oneOf(SERIES_KINDS, kind);
  if (!k) return { shape: chart.shape, mode: chart.mode };
  if (k === 'bar') return { shape: 'bar', mode: 'line' };
  if (k === 'scatter') return { shape: 'scatter', mode: 'line' };
  if (k === 'step') return { shape: 'line', mode: 'step' };
  if (k === 'spline') return { shape: 'line', mode: 'spline' };
  return { shape: k, mode: smooth ? 'spline' : 'line' };
}

/** The series of a config: the `series` rows, else the single `entity`. At most MAX_SERIES; `dropped` counts the rest. */
export function planSeries(cfg: Record<string, unknown>): {
  series: SeriesPlan[];
  dropped: number;
} {
  const look = chartLook(cfg.chart_type, cfg.stacked, cfg.smooth);
  const smooth = cfg.smooth === true;
  const listed = (Array.isArray(cfg.series) ? cfg.series : []).flatMap((r: unknown) =>
    typeof r === 'string'
      ? [{ entity: r }]
      : isRecord(r) && typeof r.entity === 'string' && r.entity
        ? [r]
        : [],
  );
  const rows = listed.length
    ? listed
    : typeof cfg.entity === 'string' && cfg.entity
      ? [{ entity: cfg.entity }]
      : [];
  const series = rows.slice(0, MAX_SERIES).map((r, index): SeriesPlan => {
    const { shape, mode } = seriesShape(r.type, look, smooth);
    return {
      key: String(index),
      index,
      entity: String(r.entity),
      name: text(r.name),
      shape,
      mode,
      axis: oneOf(AXES, r.axis) ?? 'auto',
      color: text(r.color),
      width: num(r.width),
      dash: text(r.dash),
      fill: num(r.fill),
      gradient: bool(r.gradient),
      glow: num(r.glow),
      opacity: num(r.opacity),
      attribute: text(r.attribute),
      aggregate: oneOf(AGGREGATES, r.aggregate),
      unit: text(r.unit),
      hidden: r.hidden === true,
      marker: bool(r.show_marker),
      band: r.show_min_max === true && shape !== 'bar' && shape !== 'scatter',
    };
  });
  return { series, dropped: Math.max(0, rows.length - MAX_SERIES) };
}

/** The periods the chips offer: the config's list in the canonical order, else all five. The selected one is always among them. */
export function chipPeriods(periods: unknown, selected: Period): Period[] {
  const wanted = Array.isArray(periods) ? PERIODS.filter((p) => periods.includes(p)) : [...PERIODS];
  const list = wanted.length ? wanted : [...PERIODS];
  return list.includes(selected) ? list : PERIODS.filter((p) => p === selected || list.includes(p));
}

export const periodOf = (v: unknown): Period => oneOf(PERIODS, v) ?? 'day';

/** Where a series reads from: statistics for month and year (or when asked), history for short windows. An attribute can only come from history. */
export function sourceFor(
  source: unknown,
  period: Period,
  s: Pick<SeriesPlan, 'attribute'>,
): 'history' | 'statistics' {
  if (s.attribute) return 'history';
  const want = oneOf(SOURCES, source) ?? 'auto';
  if (want !== 'auto') return want;
  return period === 'month' || period === 'year' ? 'statistics' : 'history';
}

/** The statistics fields to try for a series, best first: its aggregate, else the mean, then the per period change and the state (counters have no mean). */
export function statFields(s: Pick<SeriesPlan, 'aggregate'>): StatField[] {
  switch (s.aggregate) {
    case 'min':
    case 'max':
    case 'sum':
    case 'mean':
    case 'change':
      return [s.aggregate];
    case 'last':
      return ['state'];
    default:
      return ['mean', 'change', 'state'];
  }
}

/** Whether bars and bands need the history in buckets: bars always, other shapes when an aggregate is asked for or a band is drawn. */
export const bucketsHistory = (s: Pick<SeriesPlan, 'shape' | 'aggregate' | 'band'>): boolean =>
  s.shape === 'bar' || s.band || s.aggregate !== undefined;

/** Time of an annotation: ISO text, epoch ms or seconds, `now`, or relative to now (`-6h`, `-30m`, `-2d`, `+1h`). Null when it cannot be read. */
export function parseTime(raw: unknown, now: number): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw < 1e11 ? raw * 1000 : raw;
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase();
  if (s === 'now') return now;
  const rel = /^([+-]?)(\d+(?:\.\d+)?)\s*(m|h|d|w)$/.exec(s);
  if (rel) {
    const unit = { m: 60_000, h: 3_600_000, d: 86_400_000, w: 7 * 86_400_000 }[
      rel[3] as 'm' | 'h' | 'd' | 'w'
    ];
    return now + (rel[1] === '+' ? 1 : -1) * Number(rel[2]) * unit;
  }
  const t = parseDateText(raw);
  return Number.isFinite(t) ? t : null;
}

export type ThresholdPlan = {
  value: number;
  axis: AxisId;
  label?: string;
  color?: string;
  dash?: string;
  width?: number;
  zone: 'none' | 'above' | 'below';
  zoneColor?: string;
  zoneOpacity: number;
};

/** Threshold and target lines. Rows without a numeric value are skipped. */
export function planThresholds(rows: unknown): ThresholdPlan[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((r) => {
    if (!isRecord(r)) return [];
    const value = num(r.value);
    if (value === undefined) return [];
    return [
      {
        value,
        axis: r.axis === 'right' ? 'right' : 'left',
        label: text(r.label),
        color: text(r.color),
        dash: text(r.dash),
        width: num(r.width),
        zone: oneOf(['none', 'above', 'below'] as const, r.zone) ?? 'none',
        zoneColor: text(r.zone_color),
        zoneOpacity: Math.min(1, Math.max(0, num(r.zone_opacity) ?? 0.1)),
      } satisfies ThresholdPlan,
    ];
  });
}

export type AnnotationPlan = {
  time: number | null;
  value?: number;
  axis: AxisId;
  text: string;
  color?: string;
  dash?: string;
};

/** Annotations: a vertical marker at a time, a dot with a callout at a time and value, or a label at a value. Rows with neither are skipped. */
export function planAnnotations(rows: unknown, now: number): AnnotationPlan[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((r) => {
    if (!isRecord(r)) return [];
    const time = parseTime(r.time, now);
    const value = num(r.value);
    if (time === null && value === undefined) return [];
    return [
      {
        time,
        value,
        axis: r.axis === 'right' ? 'right' : 'left',
        text: text(r.text) ?? '',
        color: text(r.color),
        dash: text(r.dash),
      } satisfies AnnotationPlan,
    ];
  });
}

/** What makes two fetches the same: the series' data settings (not their looks), the period, the source and compare. */
export function requestSignature(
  series: readonly SeriesPlan[],
  period: Period,
  source: unknown,
  compare: boolean,
): string {
  const rows = series.map((s) =>
    [
      s.entity,
      s.attribute ?? '',
      s.aggregate ?? '',
      s.unit ?? '',
      s.shape === 'bar' ? 'b' : '',
      s.band ? 'band' : '',
      sourceFor(source, period, s),
    ].join(':'),
  );
  return `${period}|${compare ? 'c' : ''}|${rows.join(',')}`;
}
