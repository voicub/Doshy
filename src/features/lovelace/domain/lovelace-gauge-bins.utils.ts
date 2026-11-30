import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';

// Distribution maths for the histogram: sorted statistics, percentiles, bins (automatic, by count or by width), the cumulative share, a normal curve and the day profile. Pure.

export const MAX_BINS = 200;
const MIN_AUTO = 5;
const MAX_AUTO = 40;

export const sortedValues = (values: readonly number[]): number[] =>
  values.filter(Number.isFinite).sort((a, b) => a - b);

export const mean = (values: readonly number[]): number | null =>
  values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;

/** The p-th percentile (0..100) of an ascending list by linear interpolation; null for an empty list. */
export function percentile(sorted: readonly number[], p: number): number | null {
  if (!sorted.length) return null;
  const x = (Math.min(100, Math.max(0, p)) / 100) * (sorted.length - 1);
  const lo = Math.floor(x);
  const hi = Math.ceil(x);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (x - lo);
}

export const median = (sorted: readonly number[]): number | null => percentile(sorted, 50);

/** Population standard deviation (0 for one value, null for none). */
export function stddev(values: readonly number[]): number | null {
  const m = mean(values);
  return m === null
    ? null
    : Math.sqrt(values.reduce((s, v) => s + (v - m) ** 2, 0) / values.length);
}

/** 1, 2 or 5 times a power of ten, at least `raw`. */
export function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
}

/** How many bins suit this data (Freedman-Diaconis, Sturges when the middle half is flat), between 5 and 40. */
export function autoBinCount(sorted: readonly number[]): number {
  const n = sorted.length;
  if (n < 2) return 1;
  const range = sorted[n - 1] - sorted[0];
  if (range === 0) return 1;
  const iqr = (percentile(sorted, 75) ?? 0) - (percentile(sorted, 25) ?? 0);
  const fd = iqr > 0 ? Math.ceil(range / ((2 * iqr) / Math.cbrt(n))) : Math.ceil(Math.log2(n) + 1);
  return Math.min(MAX_AUTO, Math.max(MIN_AUTO, fd));
}

export type Bin = { from: number; to: number; count: number; share: number };
export type BinOptions = { count?: number; width?: number; min?: number; max?: number };
export type Binned = { bins: Bin[]; from: number; to: number; width: number; total: number };

const EMPTY: Binned = { bins: [], from: 0, to: 0, width: 0, total: 0 };

/** Bins of the values: `width` wins over `count`, neither means automatic. `min` and `max` clip the data and set the ends. The last bin includes its upper edge. */
export function computeBins(values: readonly number[], o: BinOptions = {}): Binned {
  const sorted = sortedValues(values).filter(
    (v) => (o.min === undefined || v >= o.min) && (o.max === undefined || v <= o.max),
  );
  if (!sorted.length) return EMPTY;
  const lo = o.min ?? sorted[0];
  const hi = o.max ?? sorted[sorted.length - 1];
  let width: number;
  let from: number;
  let count: number;
  if (hi <= lo) {
    width = 1;
    from = lo - 0.5;
    count = 1;
  } else if (o.width && o.width > 0) {
    width = Math.max(o.width, (hi - lo) / MAX_BINS);
    from = o.min !== undefined ? lo : Math.floor(lo / width) * width;
    count = Math.max(1, Math.ceil((hi - from) / width - 1e-9));
  } else if (o.count && o.count > 0) {
    count = Math.min(MAX_BINS, Math.max(1, Math.floor(o.count)));
    width = (hi - lo) / count;
    from = lo;
  } else {
    width = niceStep((hi - lo) / autoBinCount(sorted));
    from = o.min !== undefined ? lo : Math.floor(lo / width + 1e-9) * width;
    count = Math.max(1, Math.ceil((hi - from) / width - 1e-9));
  }
  const counts = new Array<number>(count).fill(0);
  for (const v of sorted)
    counts[Math.min(count - 1, Math.max(0, Math.floor((v - from) / width + 1e-9)))]++;
  const total = sorted.length;
  const bins = counts.map((c, i) => ({
    from: +(from + i * width).toPrecision(12),
    to: +(from + (i + 1) * width).toPrecision(12),
    count: c,
    share: c / total,
  }));
  return { bins, from, to: from + count * width, width, total };
}

/** Running share of the data up to the end of each bin (the last one is 1). */
export function cumulativeShares(bins: readonly Bin[]): number[] {
  let run = 0;
  return bins.map((b) => (run += b.share));
}

/** The bell curve of a mean and spread as expected counts per bin, sampled `n` times from `from` to `to` (empty when the spread is 0). */
export function normalCurve(
  m: number,
  sd: number,
  from: number,
  to: number,
  binWidth: number,
  total: number,
  n = 60,
): { x: number; y: number }[] {
  if (!(sd > 0) || !(to > from) || n < 2) return [];
  return Array.from({ length: n }, (_, i) => {
    const x = from + ((to - from) * i) / (n - 1);
    return {
      x,
      y: (total * binWidth * Math.exp(-0.5 * ((x - m) / sd) ** 2)) / (sd * Math.sqrt(2 * Math.PI)),
    };
  });
}

export type HourBucket = {
  hour: number;
  mean: number | null;
  min: number | null;
  max: number | null;
  count: number;
};

/** The average value for each hour of the day (24 buckets). `hourOf` says which hour a time belongs to (default: the browser's local hour). */
export function dayProfile(
  pts: readonly SeriesPoint[],
  hourOf: (t: number) => number = (t) => new Date(t).getHours(),
): HourBucket[] {
  const sums = Array.from({ length: 24 }, () => ({ s: 0, n: 0, lo: Infinity, hi: -Infinity }));
  for (const p of pts) {
    const h = hourOf(p.t);
    if (!Number.isFinite(p.v) || !(h >= 0 && h < 24)) continue;
    const b = sums[Math.floor(h)];
    b.s += p.v;
    b.n++;
    b.lo = Math.min(b.lo, p.v);
    b.hi = Math.max(b.hi, p.v);
  }
  return sums.map((b, hour) => ({
    hour,
    mean: b.n ? b.s / b.n : null,
    min: b.n ? b.lo : null,
    max: b.n ? b.hi : null,
    count: b.n,
  }));
}
