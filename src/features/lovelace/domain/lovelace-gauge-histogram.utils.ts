import {
  linearScale,
  linePath,
  niceDomain,
  niceTicks,
} from '@/features/lovelace/domain/lovelace-chart-math.utils';
import type { Binned, Bin, HourBucket } from '@/features/lovelace/domain/lovelace-gauge-bins.utils';
import {
  cumulativeShares,
  normalCurve,
} from '@/features/lovelace/domain/lovelace-gauge-bins.utils';

// The geometry of the histogram card: bars, axes, the bell curve, the cumulative line and the markers of a distribution, and the 24 bars of a day profile. Pure: numbers in, pixels out.

export type Box = { w: number; h: number; l: number; r: number; t: number; b: number };
export type Plot = { x0: number; x1: number; y0: number; y1: number };

export const plotOf = (b: Box): Plot => ({
  x0: b.l,
  x1: Math.max(b.l + 1, b.w - b.r),
  y0: b.t,
  y1: Math.max(b.t + 1, b.h - b.b),
});

export type HistBar = { x: number; y: number; w: number; h: number; bin: Bin; index: number };
export type Tick = { v: number; p: number };
export type Stats = {
  mean: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  sd: number | null;
};

export type HistogramLayout = {
  plot: Plot;
  bars: HistBar[];
  yTicks: Tick[];
  xTicks: Tick[];
  curve: string;
  cumulative: string;
  cumTicks: Tick[];
  /** x of each marker in px, null when it is off the plot or the data is empty */ markers: {
    mean: number | null;
    median: number | null;
    min: number | null;
    max: number | null;
  };
};

const GAP = 2;
const X_TICKS = 5;
const Y_TICKS = 4;

export function histogramLayout(
  binned: Binned,
  stats: Stats,
  box: Box,
  o: { curve: boolean; cumulative: boolean },
): HistogramLayout {
  const plot = plotOf(box);
  const empty: HistogramLayout = {
    plot,
    bars: [],
    yTicks: [],
    xTicks: [],
    curve: '',
    cumulative: '',
    cumTicks: [],
    markers: { mean: null, median: null, min: null, max: null },
  };
  if (!binned.bins.length || binned.to <= binned.from) return empty;
  const x = linearScale(binned.from, binned.to, plot.x0, plot.x1);
  const maxCount = Math.max(1, ...binned.bins.map((b) => b.count));
  const curvePts =
    o.curve && stats.mean !== null && stats.sd
      ? normalCurve(stats.mean, stats.sd, binned.from, binned.to, binned.width, binned.total)
      : [];
  const peak = Math.max(maxCount, ...curvePts.map((p) => p.y));
  const ticks = niceTicks(0, peak, Y_TICKS);
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : peak;
  const yTop = Math.ceil(peak / step - 1e-9) * step;
  const y = linearScale(0, yTop, plot.y1, plot.y0);
  const bars = binned.bins.map((bin, index) => {
    const x0 = x(bin.from);
    const x1 = x(bin.to);
    const top = y(bin.count);
    return {
      x: x0 + GAP / 2,
      y: top,
      w: Math.max(1, x1 - x0 - GAP),
      h: Math.max(bin.count > 0 ? 1 : 0, plot.y1 - top),
      bin,
      index,
    };
  });
  const inside = (v: number | null): number | null =>
    v === null || v < binned.from || v > binned.to ? null : x(v);
  const cum = cumulativeShares(binned.bins);
  const cy = linearScale(0, 1, plot.y1, plot.y0);
  const cumPts = o.cumulative
    ? [{ x: plot.x0, y: cy(0) }, ...cum.map((c, i) => ({ x: x(binned.bins[i].to), y: cy(c) }))]
    : [];
  return {
    plot,
    bars,
    yTicks: niceTicks(0, y.domain[1], Y_TICKS).map((v) => ({ v, p: y(v) })),
    xTicks: niceTicks(binned.from, binned.to, X_TICKS).map((v) => ({ v, p: x(v) })),
    curve: curvePts.length
      ? linePath(
          curvePts.map((p) => ({ x: x(p.x), y: y(p.y) })),
          'spline',
        )
      : '',
    cumulative: linePath(cumPts, 'line'),
    cumTicks: o.cumulative ? [0, 0.5, 1].map((v) => ({ v: v * 100, p: cy(v) })) : [],
    markers: {
      mean: inside(stats.mean),
      median: inside(stats.median),
      min: inside(stats.min),
      max: inside(stats.max),
    },
  };
}

export type ProfileBar = {
  x: number;
  y: number;
  w: number;
  h: number;
  hour: number;
  mean: number | null;
  yLo: number | null;
  yHi: number | null;
  min: number | null;
  max: number | null;
  count: number;
};
export type ProfileLayout = {
  plot: Plot;
  bars: ProfileBar[];
  yTicks: Tick[];
  xTicks: Tick[];
  meanY: number | null;
  domain: [number, number];
};

const HOURS = 24;
const HOUR_TICK_EVERY = 3;
const NARROW_PX = 300;

/** The 24 bars of a day profile. The scale starts at zero (`zeroBase`) or fits the data; `mean` is the dashed line of the overall average. */
export function profileLayout(
  buckets: readonly HourBucket[],
  box: Box,
  o: { zeroBase: boolean; range: boolean; mean: number | null },
): ProfileLayout {
  const plot = plotOf(box);
  const filled = buckets.filter((b) => b.mean !== null);
  if (!filled.length)
    return { plot, bars: [], yTicks: [], xTicks: [], meanY: null, domain: [0, 1] };
  const lows = filled.map((b) => (o.range ? (b.min as number) : (b.mean as number)));
  const highs = filled.map((b) => (o.range ? (b.max as number) : (b.mean as number)));
  const domain = niceDomain(Math.min(...lows), Math.max(...highs), {
    zero: o.zeroBase,
    pad: 0.04,
    count: Y_TICKS,
  });
  const y = linearScale(domain[0], domain[1], plot.y1, plot.y0);
  const slot = (plot.x1 - plot.x0) / HOURS;
  const every = plot.x1 - plot.x0 < NARROW_PX ? HOUR_TICK_EVERY * 2 : HOUR_TICK_EVERY;
  const base = y(Math.max(domain[0], Math.min(0, domain[1])));
  const bars = buckets.map((b) => {
    const top = b.mean === null ? base : y(b.mean);
    return {
      x: plot.x0 + b.hour * slot + slot * 0.14,
      y: Math.min(top, base),
      w: slot * 0.72,
      h: b.mean === null ? 0 : Math.max(1, Math.abs(base - top)),
      hour: b.hour,
      mean: b.mean,
      yLo: b.min === null ? null : y(b.min),
      yHi: b.max === null ? null : y(b.max),
      min: b.min,
      max: b.max,
      count: b.count,
    };
  });
  return {
    plot,
    bars,
    yTicks: niceTicks(domain[0], domain[1], Y_TICKS).map((v) => ({ v, p: y(v) })),
    xTicks: Array.from({ length: HOURS / every }, (_, i) => ({
      v: i * every,
      p: plot.x0 + (i * every + 0.5) * slot,
    })),
    meanY: o.mean === null ? null : y(o.mean),
    domain,
  };
}
