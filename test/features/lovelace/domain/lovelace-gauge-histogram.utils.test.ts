import { expect, test } from 'vitest';
import {
  computeBins,
  dayProfile,
  mean,
  median,
  sortedValues,
  stddev,
} from '@/features/lovelace/domain/lovelace-gauge-bins.utils';
import {
  histogramLayout,
  plotOf,
  profileLayout,
  type Box,
  type Stats,
} from '@/features/lovelace/domain/lovelace-gauge-histogram.utils';

const box: Box = { w: 300, h: 160, l: 30, r: 10, t: 10, b: 20 };
const data = Array.from({ length: 100 }, (_, i) => 10 + (i % 20));
const stats = (v: number[]): Stats => ({
  mean: mean(v),
  median: median(sortedValues(v)),
  min: Math.min(...v),
  max: Math.max(...v),
  sd: stddev(v),
});

test('plotOf leaves room for the axes and never inverts', () => {
  expect(plotOf(box)).toEqual({ x0: 30, x1: 290, y0: 10, y1: 140 });
  const tiny = plotOf({ w: 10, h: 10, l: 30, r: 30, t: 20, b: 20 });
  expect(tiny.x1).toBeGreaterThan(tiny.x0);
  expect(tiny.y1).toBeGreaterThan(tiny.y0);
});

test('histogramLayout puts one bar per bin inside the plot, taller for more counts', () => {
  const b = computeBins(data, { count: 5 });
  const l = histogramLayout(b, stats(data), box, { curve: false, cumulative: false });
  expect(l.bars).toHaveLength(5);
  expect(
    l.bars.every(
      (r) =>
        r.x >= l.plot.x0 &&
        r.x + r.w <= l.plot.x1 + 0.01 &&
        r.y >= l.plot.y0 - 0.01 &&
        r.y + r.h <= l.plot.y1 + 0.01,
    ),
  ).toBe(true);
  const tallest = l.bars.reduce((m, r) => (r.bin.count > m.bin.count ? r : m));
  expect(tallest.h).toBeGreaterThanOrEqual(Math.max(...l.bars.map((r) => r.h)) - 0.01);
  expect(l.curve).toBe('');
  expect(l.cumulative).toBe('');
});

test('histogramLayout draws the curve and the cumulative line on request', () => {
  const b = computeBins(data, { count: 10 });
  const l = histogramLayout(b, stats(data), box, { curve: true, cumulative: true });
  expect(l.curve.startsWith('M')).toBe(true);
  expect(l.cumulative.startsWith('M')).toBe(true);
  expect(l.cumTicks.map((t) => t.v)).toEqual([0, 50, 100]);
  expect(l.markers.mean).not.toBeNull();
  expect(l.markers.max).not.toBeNull();
});

test('histogramLayout handles empty data and a markers outside the range', () => {
  const none = histogramLayout(
    computeBins([]),
    { mean: null, median: null, min: null, max: null, sd: null },
    box,
    { curve: true, cumulative: true },
  );
  expect(none.bars).toEqual([]);
  expect(none.markers.mean).toBeNull();
  const b = computeBins([1, 2, 3], { count: 3 });
  const l = histogramLayout(b, { mean: 99, median: -5, min: 1, max: 3, sd: 0 }, box, {
    curve: true,
    cumulative: false,
  });
  expect(l.markers.mean).toBeNull();
  expect(l.markers.median).toBeNull();
  expect(l.curve).toBe('');
});

test('histogramLayout y ticks start at zero and cover the tallest bar', () => {
  const b = computeBins(data, { count: 4 });
  const l = histogramLayout(b, stats(data), box, { curve: false, cumulative: false });
  expect(l.yTicks[0].v).toBe(0);
  expect(l.yTicks[l.yTicks.length - 1].v).toBeGreaterThanOrEqual(
    Math.max(...b.bins.map((x) => x.count)),
  );
});

test('profileLayout gives 24 bars and ticks every three hours', () => {
  const H = 3_600_000;
  const pts = Array.from({ length: 48 }, (_, i) => ({ t: i * H, v: 10 + (i % 24) }));
  const p = dayProfile(pts, (t) => new Date(t).getUTCHours());
  const l = profileLayout(p, { ...box, w: 400 }, { zeroBase: true, range: true, mean: 21 });
  expect(l.bars).toHaveLength(24);
  expect(l.xTicks.map((t) => t.v)).toEqual([0, 3, 6, 9, 12, 15, 18, 21]);
  expect(l.domain[0]).toBe(0);
  expect(l.meanY).not.toBeNull();
  expect(l.bars[23].h).toBeGreaterThan(l.bars[0].h);
});

test('profileLayout labels every six hours when the plot is narrow', () => {
  const p = dayProfile([{ t: 0, v: 1 }], (t) => new Date(t).getUTCHours());
  expect(
    profileLayout(p, { ...box, w: 200 }, { zeroBase: true, range: false, mean: null }).xTicks.map(
      (t) => t.v,
    ),
  ).toEqual([0, 6, 12, 18]);
});

test('profileLayout copes with empty hours and no data', () => {
  const p = dayProfile([{ t: 0, v: 5 }], (t) => new Date(t).getUTCHours());
  const l = profileLayout(p, box, { zeroBase: false, range: false, mean: null });
  expect(l.bars[0].h).toBeGreaterThan(0);
  expect(l.bars[5].h).toBe(0);
  expect(l.meanY).toBeNull();
  expect(
    profileLayout(dayProfile([]), box, { zeroBase: false, range: false, mean: null }).bars,
  ).toEqual([]);
});

test('profileLayout keeps negative values below the baseline', () => {
  const p = dayProfile(
    [
      { t: 0, v: -5 },
      { t: 3_600_000, v: 5 },
    ],
    (t) => new Date(t).getUTCHours(),
  );
  const l = profileLayout(p, box, { zeroBase: true, range: false, mean: 0 });
  expect(l.bars[0].y).toBeGreaterThanOrEqual(l.bars[1].y + l.bars[1].h - 0.01);
});
