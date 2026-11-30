import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  bucketsHistory,
  statFields,
  type ChartSource,
  type DownsampleMode,
  type SeriesPlan,
} from '@/features/lovelace/domain/lovelace-chart-model.utils';
import { convertPoints } from '@/features/lovelace/domain/lovelace-chart-units.utils';
import {
  bucketize,
  downsample,
  historyRows,
  medianStep,
  numericPoints,
  splitGaps,
  statPoints,
  type Aggregate,
  type StatField,
} from '@/features/lovelace/domain/lovelace-series.utils';

// From the raw answers of Home Assistant to what a chart draws: the points of each series (history or statistics, bucketed when bars or bands need it, converted to the wanted
// unit), the min and max band, then at draw time the window, the downsampling and the gaps. Pure.

export type SeriesData = {
  points: SeriesPoint[];
  min?: SeriesPoint[];
  max?: SeriesPoint[];
  /** the unit the points are in (after conversion) */ unit: string;
  /** a conversion to the asked unit was impossible */ unitMismatch?: boolean;
};

export type Answers = { history?: unknown; stats?: unknown };
export type Window = { from: number; to: number; bucketMs: number };

const HISTORY_AGGREGATE: Record<NonNullable<SeriesPlan['aggregate']>, Aggregate> = {
  mean: 'mean',
  min: 'min',
  max: 'max',
  sum: 'sum',
  change: 'delta',
  last: 'last',
};

const bucketPoints = (pts: readonly SeriesPoint[], w: Window, agg: Aggregate): SeriesPoint[] =>
  bucketize(pts, w.from, w.to, w.bucketMs, agg).flatMap((b) =>
    b.v === null ? [] : [{ t: b.t, v: b.v }],
  );

/** Statistics points: the first field that has any (counters have no mean). */
function statSeries(answer: unknown, s: SeriesPlan): SeriesPoint[] {
  for (const field of statFields(s)) {
    const pts = statPoints(answer, s.entity, field);
    if (pts.length) return pts;
  }
  return [];
}

const bandOf = (
  answer: unknown,
  id: string,
  field: Extract<StatField, 'min' | 'max'>,
): SeriesPoint[] => statPoints(answer, id, field);

/**
 * The data of one series. `unit` is the unit of the readings (the entity's own); the plan's `unit` converts them. History is read raw for lines and bucketed for bars, bands and an
 * explicit aggregate; statistics come in the period's own buckets.
 */
export function seriesDataFor(
  s: SeriesPlan,
  source: ChartSource,
  answers: Answers,
  w: Window,
  unit: string,
): SeriesData {
  let points: SeriesPoint[];
  let min: SeriesPoint[] | undefined;
  let max: SeriesPoint[] | undefined;
  if (source === 'statistics') {
    points = statSeries(answers.stats, s);
    if (s.band) {
      min = bandOf(answers.stats, s.entity, 'min');
      max = bandOf(answers.stats, s.entity, 'max');
    }
  } else {
    const raw = numericPoints(historyRows(answers.history, s.entity), s.attribute);
    if (bucketsHistory(s)) {
      points = bucketPoints(raw, w, HISTORY_AGGREGATE[s.aggregate ?? 'mean']);
      if (s.band) {
        min = bucketPoints(raw, w, 'min');
        max = bucketPoints(raw, w, 'max');
      }
    } else points = raw;
  }
  const conv = convertPoints(points, unit, s.unit);
  const band =
    min && max && min.length === max.length
      ? {
          min: convertPoints(min, unit, s.unit).points,
          max: convertPoints(max, unit, s.unit).points,
        }
      : undefined;
  return {
    points: conv.points,
    min: band?.min,
    max: band?.max,
    unit: conv.unit,
    unitMismatch: conv.ok ? undefined : true,
  };
}

// ---- drawing ------------------------------------------------------------------------------------------------------------------------

/** The points inside [from, to] plus the one before and the one after, so a line reaches the edges of a zoomed window. Points are time ordered. */
export function sliceWindow(pts: readonly SeriesPoint[], from: number, to: number): SeriesPoint[] {
  if (!pts.length) return [];
  let lo = 0;
  let hi = pts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].t < from) lo = mid + 1;
    else hi = mid;
  }
  const first = Math.max(0, lo - 1);
  let end = lo;
  while (end < pts.length && pts[end].t <= to) end++;
  return pts.slice(first, Math.min(pts.length, end + 1));
}

/** The biggest gap (ms) a line crosses: ten times the usual step, at least 15 minutes, and at least four drawn points apart. */
export const gapLimit = (raw: readonly SeriesPoint[], spanMs: number, budget: number): number =>
  Math.max(15 * 60_000, medianStep(raw) * 10, (4 * spanMs) / Math.max(1, budget));

/** Merge neighbouring bars until at most `max` remain (sums for counted aggregates, means for the rest). */
export function mergeBars(pts: readonly SeriesPoint[], max: number, sum: boolean): SeriesPoint[] {
  if (pts.length <= max || max < 1) return pts.slice();
  const per = Math.ceil(pts.length / max);
  const out: SeriesPoint[] = [];
  for (let i = 0; i < pts.length; i += per) {
    const chunk = pts.slice(i, i + per);
    const total = chunk.reduce((a, p) => a + p.v, 0);
    out.push({
      t: chunk[0].t + (chunk[chunk.length - 1].t - chunk[0].t) / 2,
      v: sum ? total : total / chunk.length,
    });
  }
  return out;
}

export type DrawOptions = {
  widthPx: number;
  mode: DownsampleMode;
  splitGaps: boolean;
  /** pieces for bars: no gaps, merged */ bars?: boolean;
  sumBars?: boolean;
};

/** Line pieces of a series in a time window: sliced, capped to about one point per two pixels, broken at gaps. */
export function drawPieces(
  pts: readonly SeriesPoint[],
  from: number,
  to: number,
  o: DrawOptions,
): SeriesPoint[][] {
  const win = sliceWindow(pts, from, to);
  if (!win.length) return [];
  if (o.bars) return [mergeBars(win, Math.max(1, Math.floor(o.widthPx / 3)), o.sumBars === true)];
  const budget = Math.max(24, Math.min(600, Math.round(o.widthPx / 2)));
  const small =
    o.mode === 'none' || win.length <= budget ? win : downsample(win, o.widthPx, o.mode);
  return o.splitGaps ? splitGaps(small, gapLimit(win, to - from, budget)) : [small];
}
