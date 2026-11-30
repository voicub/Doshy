import {
  CALENDAR_RANGES,
  CELL_AGGREGATES,
  MAX_DAYS,
  MAX_MONTHS,
  MAX_WEEKS,
  WEEK_STARTS,
  type CalendarRange,
  type CellAggregate,
  type WeekStart,
} from '@/features/lovelace/domain/lovelace-grid-calendar.utils';
import { HEAT_MODES, type HeatMode } from '@/features/lovelace/domain/lovelace-grid-heatmap.utils';
import {
  CELL_SHAPES,
  type CellShape,
} from '@/features/lovelace/domain/lovelace-grid-heatmap-svg.utils';
import {
  CURVES,
  SCALE_KINDS,
  buildScale,
  fade,
  type ColorScale,
  type Curve,
  type ScaleKind,
  type ScaleStep,
} from '@/features/lovelace/domain/lovelace-grid-scale.utils';
import { colorValue } from '@/features/lovelace/domain/lovelace-style.utils';
import type { StatField } from '@/features/lovelace/domain/lovelace-series.utils';

// What the heatmap settings mean once the defaults are filled in: which statistic and which aggregate a cell uses, the clamped counts and the scale steps as a clean list. Pure.

export type HeatSource = 'statistics' | 'history';

/** The settings of the heatmap card as written in YAML (all optional). */
export type HeatConfig = {
  mode?: string;
  range?: string;
  count?: number;
  days?: number;
  week_start?: string;
  source?: string;
  statistic?: string;
  aggregate?: string;
  count_state?: string;
  scale?: string;
  min?: number;
  max?: number;
  midpoint?: number;
  levels?: number;
  curve?: string;
  steps?: unknown;
  cell_shape?: string;
  cell_size?: number;
  cell_gap?: number;
  decimals?: number;
};

export type HeatSettings = {
  mode: HeatMode;
  range: CalendarRange;
  count: number;
  days: number;
  weekStart: WeekStart;
  source: HeatSource;
  statistic: StatField;
  aggregate: CellAggregate;
  countState: string;
  scale: ScaleKind;
  levels: number;
  curve: Curve;
  steps: ScaleStep[];
  shape: CellShape;
  cellSize: number;
  gap: number;
};

const STAT_FIELDS: readonly string[] = ['mean', 'min', 'max', 'sum', 'state', 'change'];
const oneOf = <T extends string>(list: readonly T[], v: unknown, fallback: T): T =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : fallback;
const int = (v: unknown, fallback: number, lo: number, hi: number): number =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.min(hi, Math.max(lo, Math.round(v)))
    : fallback;
const num = (v: unknown, fallback: number, lo: number, hi: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;

/** `auto` statistic: the amount per period (`change`) for counters that only rise (energy, water), the mean for everything else. */
export const autoStatistic = (stateClass: unknown): StatField =>
  stateClass === 'total_increasing' || stateClass === 'total' ? 'change' : 'mean';

/** `auto` cell value: `count` when counting entries into a state, else the mean. */
export const autoAggregate = (countState: string): CellAggregate => (countState ? 'count' : 'mean');

/** The steps as sorted, valid rows (a number `from` and a colour). */
export function cleanSteps(raw: unknown): ScaleStep[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((r: unknown): ScaleStep[] => {
      if (!r || typeof r !== 'object') return [];
      const row = r as Record<string, unknown>;
      const from = typeof row.from === 'number' ? row.from : Number(row.from);
      if (!Number.isFinite(from) || typeof row.color !== 'string' || !row.color) return [];
      return [
        {
          from,
          color: row.color,
          ...(typeof row.label === 'string' && row.label ? { label: row.label } : {}),
        },
      ];
    })
    .sort((a, b) => a.from - b.from);
}

/** Every setting with its default and limits applied. `stateClass`: the entity's `state_class`, for the `auto` statistic. */
export function heatSettings(c: HeatConfig, stateClass: unknown): HeatSettings {
  const countState = typeof c.count_state === 'string' ? c.count_state.trim() : '';
  const source: HeatSource = countState
    ? 'history'
    : oneOf(['statistics', 'history'], c.source, 'statistics');
  const statistic =
    c.statistic && STAT_FIELDS.includes(c.statistic)
      ? (c.statistic as StatField)
      : autoStatistic(stateClass);
  const mode = oneOf(HEAT_MODES, c.mode, 'calendar');
  const range = oneOf(CALENDAR_RANGES, c.range, 'months');
  const maxCount = mode === 'month' || range === 'months' ? MAX_MONTHS : MAX_WEEKS;
  const steps = cleanSteps(c.steps);
  const scale = oneOf(SCALE_KINDS, c.scale, 'sequential');
  return {
    mode,
    range,
    count: int(c.count, 6, 1, maxCount),
    days: int(c.days, 28, 1, MAX_DAYS),
    weekStart: oneOf(WEEK_STARTS, c.week_start, 'monday'),
    source,
    statistic,
    aggregate:
      c.aggregate && (CELL_AGGREGATES as readonly string[]).includes(c.aggregate)
        ? (c.aggregate as CellAggregate)
        : autoAggregate(countState),
    countState,
    scale: scale === 'steps' && !steps.length ? 'sequential' : scale,
    levels: int(c.levels, 0, 0, 9),
    curve: oneOf(CURVES, c.curve, 'linear'),
    steps,
    shape: oneOf(CELL_SHAPES, c.cell_shape, 'square'),
    cellSize: int(c.cell_size, 0, 0, 120),
    gap: num(c.cell_gap, 3, 0, 12),
  };
}

/** The period in words, for the card's subtitle: `Last 6 months`, `Last 28 days by hour`. */
export function rangeLabel(s: Pick<HeatSettings, 'mode' | 'range' | 'count' | 'days'>): string {
  if (s.mode === 'hours') return `Last ${s.days} ${s.days === 1 ? 'day' : 'days'} by hour`;
  if (s.mode === 'month') return `Last ${s.count} ${s.count === 1 ? 'month' : 'months'}`;
  if (s.range === 'year') return 'Last 365 days';
  const unit = s.range === 'weeks' ? 'week' : 'month';
  return `Last ${s.count} ${s.count === 1 ? unit : `${unit}s`}`;
}

const DIVERGING_LOW = '#4a9cff';
const DIVERGING_HIGH = '#ff7a45';
/** The sequential low colour is the high colour at this strength. */
const FAINT = 0.18;
/** The neutral colour of a diverging scale: the text colour at this strength. */
const NEUTRAL = 0.12;

export type HeatColors = {
  color_low?: string;
  color_mid?: string;
  color_high?: string;
  min?: number;
  max?: number;
  midpoint?: number;
};

/** The colour scale of the card: its colours (defaults: the accent, faint to strong; blue and orange around a neutral middle for diverging), its fixed ends or the data's, its steps and levels. */
export function heatScale(
  c: HeatColors,
  s: HeatSettings,
  dataMin: number | null,
  dataMax: number | null,
): ColorScale {
  const diverging = s.scale === 'diverging';
  const high = colorValue(c.color_high) || (diverging ? DIVERGING_HIGH : 'var(--ml-accent)');
  const low = colorValue(c.color_low) || (diverging ? DIVERGING_LOW : fade(high, FAINT));
  const neutral = colorValue(c.color_mid) || fade('var(--ml-text)', NEUTRAL);
  return buildScale(
    {
      kind: s.scale,
      min: c.min,
      max: c.max,
      mid: c.midpoint,
      low,
      high,
      neutral,
      steps: s.steps,
      levels: s.levels,
      curve: s.curve,
    },
    dataMin,
    dataMax,
  );
}
