import { expect, test } from 'vitest';
import {
  drawPieces,
  gapLimit,
  mergeBars,
  seriesDataFor,
  sliceWindow,
} from '@/features/lovelace/domain/lovelace-chart-data.utils';
import { planSeries, type SeriesPlan } from '@/features/lovelace/domain/lovelace-chart-model.utils';

const MIN = 60_000;
const HOUR = 3_600_000;
const T0 = Date.parse('2026-03-01T00:00:00Z');
const plan = (row: Record<string, unknown>, chart: Record<string, unknown> = {}): SeriesPlan =>
  planSeries({ ...chart, series: [{ entity: 'sensor.a', ...row }] }).series[0];
const hist = (rows: [number, string][]) => ({
  'sensor.a': rows.map(([t, s]) => ({ s, lu: t / 1000 })),
});
const win = { from: T0, to: T0 + 6 * HOUR, bucketMs: HOUR };
const pts = (n: number, step = MIN, f = (i: number) => i) =>
  Array.from({ length: n }, (_, i) => ({ t: T0 + i * step, v: f(i) }));

test('history lines read raw numeric points and drop unavailable readings', () => {
  const answers = {
    history: hist([
      [T0, '10'],
      [T0 + MIN, 'unavailable'],
      [T0 + 2 * MIN, '12'],
      [T0 + 3 * MIN, 'unknown'],
      [T0 + 4 * MIN, 'abc'],
    ]),
  };
  const d = seriesDataFor(plan({}), 'history', answers, win, '°C');
  expect(d.points.map((p) => p.v)).toEqual([10, 12]);
  expect(d.unit).toBe('°C');
  expect(d.min).toBeUndefined();
});

test('a missing entity or an empty answer gives no points, never throws', () => {
  expect(seriesDataFor(plan({}), 'history', {}, win, '').points).toEqual([]);
  expect(
    seriesDataFor(plan({}), 'history', { history: { 'sensor.other': [] } }, win, '').points,
  ).toEqual([]);
  expect(seriesDataFor(plan({}), 'statistics', { stats: 'garbage' }, win, '').points).toEqual([]);
});

test('history bars are bucketed with the aggregate (mean by default)', () => {
  const answers = {
    history: hist([
      [T0, '10'],
      [T0 + 10 * MIN, '20'],
      [T0 + HOUR + MIN, '40'],
    ]),
  };
  const mean = seriesDataFor(plan({ type: 'bar' }), 'history', answers, win, 'W');
  expect(mean.points).toEqual([
    { t: T0, v: 15 },
    { t: T0 + HOUR, v: 40 },
  ]);
  const max = seriesDataFor(plan({ type: 'bar', aggregate: 'max' }), 'history', answers, win, 'W');
  expect(max.points.map((p) => p.v)).toEqual([20, 40]);
  const change = seriesDataFor(
    plan({ type: 'bar', aggregate: 'change' }),
    'history',
    answers,
    win,
    'W',
  );
  expect(change.points.map((p) => p.v)).toEqual([10, 0]);
});

test('a history band is the min and max of each bucket', () => {
  const answers = {
    history: hist([
      [T0, '10'],
      [T0 + 10 * MIN, '20'],
      [T0 + HOUR + MIN, '40'],
      [T0 + HOUR + 5 * MIN, '30'],
    ]),
  };
  const d = seriesDataFor(plan({ show_min_max: true }), 'history', answers, win, 'W');
  expect(d.min?.map((p) => p.v)).toEqual([10, 30]);
  expect(d.max?.map((p) => p.v)).toEqual([20, 40]);
  expect(d.points.map((p) => p.v)).toEqual([15, 35]);
});

test('statistics: the mean, the band fields, and counters fall back to change', () => {
  const row = (start: number, extra: Record<string, number>) => ({
    start,
    end: start + HOUR,
    ...extra,
  });
  const stats = {
    'sensor.a': [
      row(T0, { mean: 10, min: 8, max: 12 }),
      row(T0 + HOUR, { mean: 20, min: 18, max: 25 }),
    ],
  };
  const d = seriesDataFor(plan({ show_min_max: true }), 'statistics', { stats }, win, 'W');
  expect(d.points.map((p) => p.v)).toEqual([10, 20]);
  expect(d.min?.map((p) => p.v)).toEqual([8, 18]);
  expect(d.max?.map((p) => p.v)).toEqual([12, 25]);
  const counter = {
    'sensor.a': [
      row(T0, { sum: 5, state: 100, change: 1.5 }),
      row(T0 + HOUR, { sum: 7, state: 102, change: 2 }),
    ],
  };
  expect(
    seriesDataFor(plan({}), 'statistics', { stats: counter }, win, 'kWh').points.map((p) => p.v),
  ).toEqual([1.5, 2]);
  expect(
    seriesDataFor(
      plan({ aggregate: 'sum' }),
      'statistics',
      { stats: counter },
      win,
      'kWh',
    ).points.map((p) => p.v),
  ).toEqual([5, 7]);
  expect(
    seriesDataFor(
      plan({ aggregate: 'last' }),
      'statistics',
      { stats: counter },
      win,
      'kWh',
    ).points.map((p) => p.v),
  ).toEqual([100, 102]);
  expect(
    seriesDataFor(plan({ aggregate: 'max' }), 'statistics', { stats: counter }, win, 'kWh').points,
  ).toEqual([]);
});

test('the plan unit converts points and band together', () => {
  const stats = {
    'sensor.a': [
      { start: T0, mean: 1000, min: 500, max: 1500 },
      { start: T0 + HOUR, mean: 2000, min: 1000, max: 3000 },
    ],
  };
  const d = seriesDataFor(
    plan({ unit: 'kW', show_min_max: true }),
    'statistics',
    { stats },
    win,
    'W',
  );
  expect(d.points.map((p) => p.v)).toEqual([1, 2]);
  expect(d.min?.map((p) => p.v)).toEqual([0.5, 1]);
  expect(d.max?.map((p) => p.v)).toEqual([1.5, 3]);
  expect(d.unit).toBe('kW');
  const bad = seriesDataFor(plan({ unit: '°C' }), 'statistics', { stats }, win, 'W');
  expect(bad.unitMismatch).toBe(true);
  expect(bad.unit).toBe('W');
});

test('an attribute is read from history rows', () => {
  const answers = {
    history: {
      'sensor.a': [
        { a: { temperature: 19 }, s: 'heat', lu: T0 / 1000 },
        { s: 'heat', lu: (T0 + MIN) / 1000 },
        { a: { temperature: 21 }, s: 'heat', lu: (T0 + 2 * MIN) / 1000 },
      ],
    },
  };
  const d = seriesDataFor(plan({ attribute: 'temperature' }), 'history', answers, win, '');
  expect(d.points.map((p) => p.v)).toEqual([19, 19, 21]);
});

test('sliceWindow keeps one point past each edge', () => {
  const p = pts(10, MIN);
  expect(sliceWindow(p, T0 + 3 * MIN, T0 + 5 * MIN).map((x) => x.v)).toEqual([2, 3, 4, 5, 6]);
  expect(sliceWindow(p, T0 - 10 * MIN, T0 + 100 * MIN)).toHaveLength(10);
  expect(sliceWindow(p, T0 + 20 * MIN, T0 + 30 * MIN).map((x) => x.v)).toEqual([9]);
  expect(sliceWindow(p, T0 - 20 * MIN, T0 - 10 * MIN).map((x) => x.v)).toEqual([0]);
  expect(sliceWindow([], 0, 1)).toEqual([]);
  expect(sliceWindow(p.slice(0, 1), T0, T0 + MIN)).toHaveLength(1);
});

test('gapLimit is ten steps, at least 15 minutes, at least four drawn points', () => {
  expect(gapLimit(pts(100, MIN), HOUR, 100)).toBe(15 * MIN);
  expect(gapLimit(pts(100, 30 * MIN), 100 * HOUR, 100)).toBe(300 * MIN);
  expect(gapLimit(pts(5000, MIN), 5000 * MIN, 100)).toBe(200 * MIN);
  expect(gapLimit([], HOUR, 100)).toBe(15 * MIN);
});

test('mergeBars sums or averages neighbours down to the maximum', () => {
  const p = pts(10, HOUR, () => 2);
  expect(mergeBars(p, 20, false)).toHaveLength(10);
  const mean = mergeBars(p, 5, false);
  expect(mean).toHaveLength(5);
  expect(mean.every((x) => x.v === 2)).toBe(true);
  const sum = mergeBars(p, 5, true);
  expect(sum.every((x) => x.v === 4)).toBe(true);
  expect(sum[0].t).toBe(T0 + HOUR / 2);
  expect(mergeBars(p, 0, false)).toHaveLength(10);
});

test('drawPieces caps a 5000 point series to the width and keeps its peaks', () => {
  const p = pts(5000, 17 * 1000, (i) => (i === 2500 ? 9000 : 100 + (i % 50)));
  const from = p[0].t;
  const to = p[p.length - 1].t;
  const lttb = drawPieces(p, from, to, { widthPx: 390, mode: 'lttb', splitGaps: true });
  expect(lttb).toHaveLength(1);
  expect(lttb[0].length).toBeLessThanOrEqual(195);
  expect(Math.max(...lttb[0].map((x) => x.v))).toBe(9000);
  const mm = drawPieces(p, from, to, { widthPx: 390, mode: 'minmax', splitGaps: true });
  expect(mm[0].length).toBeLessThanOrEqual(200);
  expect(Math.max(...mm[0].map((x) => x.v))).toBe(9000);
  expect(drawPieces(p, from, to, { widthPx: 390, mode: 'none', splitGaps: true })[0]).toHaveLength(
    5000,
  );
});

test('drawPieces breaks the line at a gap, unless asked not to', () => {
  const a = pts(20, MIN);
  const b = pts(20, MIN).map((x) => ({ t: x.t + 5 * HOUR, v: x.v }));
  const both = [...a, ...b];
  expect(
    drawPieces(both, T0, T0 + 6 * HOUR, { widthPx: 600, mode: 'lttb', splitGaps: true }),
  ).toHaveLength(2);
  expect(
    drawPieces(both, T0, T0 + 6 * HOUR, { widthPx: 600, mode: 'lttb', splitGaps: false }),
  ).toHaveLength(1);
});

test('drawPieces for bars gives one merged piece, and nothing for an empty window', () => {
  const p = pts(300, HOUR, () => 1);
  const bars = drawPieces(p, p[0].t, p[299].t, {
    widthPx: 90,
    mode: 'lttb',
    splitGaps: true,
    bars: true,
    sumBars: true,
  });
  expect(bars).toHaveLength(1);
  expect(bars[0].length).toBeLessThanOrEqual(30);
  expect(bars[0].reduce((s, x) => s + x.v, 0)).toBe(300);
  expect(drawPieces([], T0, T0 + HOUR, { widthPx: 300, mode: 'lttb', splitGaps: true })).toEqual(
    [],
  );
});

test('drawPieces of one point is one piece of one point', () => {
  expect(
    drawPieces([{ t: T0, v: 5 }], T0, T0 + HOUR, { widthPx: 300, mode: 'lttb', splitGaps: true }),
  ).toEqual([[{ t: T0, v: 5 }]]);
});
