import { expect, test } from 'vitest';
import {
  planAnnotations,
  planSeries,
  planThresholds,
} from '@/features/lovelace/domain/lovelace-chart-model.utils';
import type {
  SceneInput,
  SceneOptions,
  SceneSeries,
} from '@/features/lovelace/domain/lovelace-chart-scene.model';
import { buildScene } from '@/features/lovelace/domain/lovelace-chart-scene.utils';
import { assignAxes } from '@/features/lovelace/domain/lovelace-chart-units.utils';
import {
  MARKER_CAP,
  markersOf,
  valueLabelsOf,
} from '@/features/lovelace/domain/lovelace-chart-geometry.utils';

const HOUR = 3_600_000;
const T0 = Date.parse('2026-03-01T00:00:00Z');
const T1 = T0 + 24 * HOUR;
const OPTS: SceneOptions = {
  downsample: 'lttb',
  splitGaps: true,
  markers: 'last',
  valueLabels: 'none',
  showAxes: true,
  font: 11,
};

const series = (
  rows: Record<string, unknown>[],
  chart: Record<string, unknown> = {},
  data: Record<number, { v: number[]; unit?: string; step?: number }> = {},
): SceneSeries[] =>
  planSeries({ ...chart, series: rows }).series.map((p, i) => {
    const d = data[i] ?? { v: [1, 2, 3, 2, 1] };
    const step = d.step ?? (24 * HOUR) / (d.v.length - 1 || 1);
    return {
      ...p,
      label: `S${i}`,
      color: `#00${i}`,
      data: { points: d.v.map((v, k) => ({ t: T0 + k * step, v })), unit: d.unit ?? '' },
    };
  });

const input = (
  s: SceneSeries[],
  over: Partial<SceneInput> = {},
  opts: Partial<SceneOptions> = {},
): SceneInput => ({
  size: { w: 400, h: 240 },
  series: s,
  hidden: new Set(),
  axes: assignAxes(s.map((x) => ({ key: x.key, axis: x.axis, unit: x.data.unit }))),
  window: { from: T0, to: T1 },
  bucketMs: HOUR,
  stacked: false,
  thresholds: [],
  annotations: [],
  opts: { ...OPTS, ...opts },
  ...over,
});

test('one line series: a plot inside the card, a y axis around the data, x ticks at clock times', () => {
  const sc = buildScene(
    input(
      series(
        [{ entity: 'sensor.a', type: 'line' }],
        {},
        { 0: { v: [14, 18, 22, 18, 14], unit: '°C' } },
      ),
    ),
  );
  expect(sc.empty).toBe(false);
  expect(sc.plot.x).toBeGreaterThan(0);
  expect(sc.plot.x + sc.plot.w).toBeLessThanOrEqual(400);
  expect(sc.plot.y + sc.plot.h).toBeLessThanOrEqual(240);
  expect(sc.left?.unit).toBe('°C');
  expect(sc.right).toBeNull();
  expect(sc.left!.domain[0]).toBeLessThanOrEqual(14);
  expect(sc.left!.domain[1]).toBeGreaterThanOrEqual(22);
  expect(sc.xTicks.length).toBeGreaterThanOrEqual(3);
  expect(sc.series[0].pieces).toHaveLength(1);
  expect(sc.series[0].pieces[0]).toHaveLength(5);
  const [first] = sc.series[0].pieces[0];
  expect(first.x).toBeCloseTo(sc.plot.x);
  expect(sc.series[0].last).not.toBeNull();
  expect(sc.slot).toBeNull();
});

test('pixel y grows downwards: a higher value is nearer the top', () => {
  const sc = buildScene(
    input(series([{ entity: 'sensor.a', type: 'line' }], {}, { 0: { v: [0, 10, 20] } })),
  );
  const [a, b, c] = sc.series[0].pieces[0];
  expect(a.y).toBeGreaterThan(b.y);
  expect(b.y).toBeGreaterThan(c.y);
  expect(a.y).toBeLessThanOrEqual(sc.plot.y + sc.plot.h);
  expect(c.y).toBeGreaterThanOrEqual(sc.plot.y);
});

test('two units give two axes; the right axis has its own domain and ticks', () => {
  const s = series(
    [
      { entity: 'sensor.a', type: 'line' },
      { entity: 'sensor.b', type: 'line' },
    ],
    {},
    { 0: { v: [14, 22], unit: '°C' }, 1: { v: [30, 70], unit: '%' } },
  );
  const sc = buildScene(input(s));
  expect(sc.left?.unit).toBe('°C');
  expect(sc.right?.unit).toBe('%');
  expect(sc.right!.domain[0]).toBeLessThanOrEqual(30);
  expect(sc.right!.domain[1]).toBeGreaterThanOrEqual(70);
  expect(sc.right!.ticks.length).toBeGreaterThanOrEqual(3);
  expect(sc.series.map((g) => g.axis)).toEqual(['left', 'right']);
});

test('a third unit is not drawn and the scene says so', () => {
  const s = series(
    [
      { entity: 'sensor.a', type: 'line' },
      { entity: 'sensor.b', type: 'line' },
      { entity: 'sensor.c', type: 'line' },
    ],
    {},
    { 0: { v: [1, 2], unit: 'A' }, 1: { v: [1, 2], unit: 'B' }, 2: { v: [1, 2], unit: 'C' } },
  );
  const sc = buildScene(input(s));
  expect(sc.series).toHaveLength(2);
  expect(sc.notes.join(' ')).toMatch(/S2 is not drawn/);
});

test('an axis with explicit mixed units says so', () => {
  const s = series(
    [
      { entity: 'sensor.a', type: 'line', axis: 'left' },
      { entity: 'sensor.b', type: 'line', axis: 'left' },
    ],
    {},
    { 0: { v: [1, 2], unit: 'W' }, 1: { v: [1, 2], unit: 'kW' } },
  );
  expect(buildScene(input(s)).notes.join(' ')).toMatch(/left axis mixes units: W, kW/);
});

test('a unit that could not be converted is noted', () => {
  const s = series(
    [{ entity: 'sensor.a', type: 'line', unit: '°C' }],
    {},
    { 0: { v: [1, 2], unit: 'W' } },
  );
  s[0].data.unitMismatch = true;
  expect(buildScene(input(s)).notes.join(' ')).toMatch(/S0 cannot be converted/);
});

test('hidden series are not drawn and do not stretch the axis', () => {
  const s = series(
    [
      { entity: 'sensor.a', type: 'line' },
      { entity: 'sensor.b', type: 'line' },
    ],
    {},
    { 0: { v: [1, 2, 3], unit: 'W' }, 1: { v: [1000, 2000, 3000], unit: 'W' } },
  );
  const all = buildScene(input(s));
  const hidden = buildScene(input(s, { hidden: new Set(['1']) }));
  expect(all.left!.domain[1]).toBeGreaterThanOrEqual(3000);
  expect(hidden.left!.domain[1]).toBeLessThan(10);
  expect(hidden.series.map((g) => g.plan.key)).toEqual(['0']);
});

test('all series hidden or without data is an empty scene without axes', () => {
  const s = series([{ entity: 'sensor.a', type: 'line' }]);
  const none = buildScene(input(s, { hidden: new Set(['0']) }));
  expect(none.empty).toBe(true);
  expect(none.left).toBeNull();
  const noData = buildScene(
    input(series([{ entity: 'sensor.a', type: 'line' }], {}, { 0: { v: [] } })),
  );
  expect(noData.empty).toBe(true);
});

test('one point is a piece of one point', () => {
  const sc = buildScene(
    input(series([{ entity: 'sensor.a', type: 'line' }], {}, { 0: { v: [5] } })),
  );
  expect(sc.empty).toBe(false);
  expect(sc.series[0].pieces.flat()).toHaveLength(1);
  expect(sc.left!.domain[1]).toBeGreaterThan(sc.left!.domain[0]);
});

test('a gap breaks the line into two pieces', () => {
  const s = series([{ entity: 'sensor.a', type: 'line' }]);
  s[0].data.points = [0, 1, 2, 3, 30, 31, 32, 33].map((h, i) => ({
    t: T0 + h * 10 * 60_000,
    v: i,
  }));
  const split = buildScene(input(s, { window: { from: T0, to: T0 + 340 * 60_000 } }));
  expect(split.series[0].pieces).toHaveLength(2);
  const joined = buildScene(
    input(s, { window: { from: T0, to: T0 + 340 * 60_000 } }, { splitGaps: false }),
  );
  expect(joined.series[0].pieces).toHaveLength(1);
});

test('a window zoom shows only the points of the window (plus the edges) and re-ranges the axis', () => {
  const s = series(
    [{ entity: 'sensor.a', type: 'line' }],
    {},
    { 0: { v: Array.from({ length: 25 }, (_, i) => (i < 12 ? i : 100 + i)), step: HOUR } },
  );
  const full = buildScene(input(s));
  const zoom = buildScene(input(s, { window: { from: T0, to: T0 + 6 * HOUR } }));
  expect(full.left!.domain[1]).toBeGreaterThan(100);
  expect(zoom.left!.domain[1]).toBeLessThan(20);
  expect(zoom.series[0].pieces.flat().length).toBeLessThanOrEqual(8);
  expect(zoom.series[0].last).toBeNull();
  expect(zoom.series[0].hit.pts.every((p) => p.t <= T0 + 6 * HOUR + 1)).toBe(true);
});

test('bars: the slot is the bucket step, bars are centred on their times and the domain is padded', () => {
  const s = series(
    [{ entity: 'sensor.a', type: 'bar' }],
    {},
    { 0: { v: [5, 10, 7, 3], step: 6 * HOUR } },
  );
  const sc = buildScene(input(s, { bucketMs: 6 * HOUR, window: { from: T0, to: T0 + 18 * HOUR } }));
  expect(sc.slot?.ms).toBe(6 * HOUR);
  expect(sc.domain[0]).toBe(T0 - 3 * HOUR);
  expect(sc.domain[1]).toBe(T0 + 21 * HOUR);
  expect(sc.left!.domain[0]).toBe(0);
  const bars = sc.series[0].bars;
  expect(bars).toHaveLength(4);
  const centre = bars[0].x + bars[0].w / 2;
  expect(centre).toBeCloseTo(sc.x(T0));
  expect(bars[1].h).toBeGreaterThan(bars[0].h);
  expect(bars.every((b) => b.h > 0 && b.w > 0)).toBe(true);
  expect(sc.series[0].hit.tol).toBe(3 * HOUR);
});

test('grouped bars sit side by side, stacked bars on top of each other', () => {
  const rows = [
    { entity: 'sensor.a', type: 'bar' },
    { entity: 'sensor.b', type: 'bar' },
  ];
  const data = {
    0: { v: [5, 6, 7], step: 6 * HOUR, unit: 'W' },
    1: { v: [2, 3, 4], step: 6 * HOUR, unit: 'W' },
  };
  const win = { window: { from: T0, to: T0 + 12 * HOUR }, bucketMs: 6 * HOUR };
  const grouped = buildScene(input(series(rows, {}, data), win));
  const [g0, g1] = grouped.series;
  expect(g1.bars[0].x).toBeGreaterThan(g0.bars[0].x + g0.bars[0].w - 0.01);
  expect(g0.bars[0].base).toBeCloseTo(g1.bars[0].base);
  const stacked = buildScene(input(series(rows, {}, data), { ...win, stacked: true }));
  const [s0, s1] = stacked.series;
  expect(s1.bars[0].x).toBeCloseTo(s0.bars[0].x);
  expect(s1.bars[0].base).toBeCloseTo(s0.bars[0].base - s0.bars[0].h);
  expect(stacked.left!.domain[1]).toBeGreaterThanOrEqual(11);
  expect(stacked.series[1].hit.pts[0].v).toBe(2);
});

test('stacked areas: the lower edge of a layer is the top of the layer below, the axis fits the total', () => {
  const rows = [
    { entity: 'sensor.a', type: 'area' },
    { entity: 'sensor.b', type: 'area' },
  ];
  const data = { 0: { v: [10, 10, 10], unit: 'W' }, 1: { v: [5, 5, 5], unit: 'W' } };
  const sc = buildScene(input(series(rows, {}, data), { stacked: true }));
  const [a, b] = sc.series;
  expect(a.lower[0][0].y).toBeCloseTo(a.base);
  expect(b.lower[0][1].y).toBeCloseTo(a.pieces[0][1].y);
  expect(b.pieces[0][1].y).toBeLessThan(a.pieces[0][1].y);
  expect(sc.left!.domain[1]).toBeGreaterThanOrEqual(15);
  expect(sc.left!.domain[0]).toBe(0);
});

test('the bar baseline is zero, and the axis keeps zero for bars even with high values', () => {
  const sc = buildScene(
    input(
      series(
        [{ entity: 'sensor.a', type: 'bar' }],
        {},
        { 0: { v: [900, 950, 980], step: 6 * HOUR } },
      ),
      { bucketMs: 6 * HOUR, window: { from: T0, to: T0 + 12 * HOUR } },
    ),
  );
  expect(sc.left!.domain[0]).toBe(0);
  expect(sc.series[0].base).toBeCloseTo(sc.left!.scale(0));
});

test('y limits and y_zero from the options', () => {
  const s = series([{ entity: 'sensor.a', type: 'line' }], {}, { 0: { v: [14, 20] } });
  expect(buildScene(input(s, {}, { yMin: 0, yMax: 40 })).left!.domain).toEqual([0, 40]);
  expect(buildScene(input(s, {}, { yZero: true })).left!.domain[0]).toBe(0);
  const bars = series(
    [{ entity: 'sensor.a', type: 'bar' }],
    {},
    { 0: { v: [14, 20], step: 6 * HOUR } },
  );
  expect(
    buildScene(input(bars, { bucketMs: 6 * HOUR }, { yZero: false })).left!.domain[0],
  ).toBeGreaterThan(0);
});

test('thresholds sit at their value on their axis, extend the range, and drop out when the person cut the range', () => {
  const s = series([{ entity: 'sensor.a', type: 'line' }], {}, { 0: { v: [14, 20] } });
  const th = planThresholds([
    { value: 30, label: 'High' },
    { value: 17, label: 'Target' },
  ]);
  const sc = buildScene(input(s, { thresholds: th }));
  expect(sc.thresholds).toHaveLength(2);
  expect(sc.left!.domain[1]).toBeGreaterThanOrEqual(30);
  expect(sc.thresholds[1].y).toBeCloseTo(sc.left!.scale(17));
  const cut = buildScene(input(s, { thresholds: th }, { yMax: 25 }));
  expect(cut.thresholds).toHaveLength(1);
});

test('a threshold for an axis that does not exist uses the one that does', () => {
  const s = series(
    [{ entity: 'sensor.a', type: 'line', axis: 'right' }],
    {},
    { 0: { v: [14, 20] } },
  );
  const sc = buildScene(input(s, { thresholds: planThresholds([{ value: 17, axis: 'left' }]) }));
  expect(sc.thresholds[0].y).toBeCloseTo(sc.right!.scale(17));
});

test('annotations: a vertical marker at a time, a dot at time and value, a label at a value; out of range ones drop', () => {
  const s = series([{ entity: 'sensor.a', type: 'line' }], {}, { 0: { v: [14, 20] } });
  const an = planAnnotations(
    [
      { time: '-6h', text: 'A' },
      { time: '-12h', value: 16, text: 'B' },
      { value: 18, text: 'C' },
      { time: '-3d', text: 'gone' },
      { value: 500, text: 'off' },
    ],
    T1,
  );
  const sc = buildScene(input(s, { annotations: an }));
  expect(sc.annotations.map((a) => a.plan.text)).toEqual(['A', 'B', 'C']);
  expect(sc.annotations[0].y).toBeNull();
  expect(sc.annotations[0].x).toBeCloseTo(sc.x(T1 - 6 * HOUR));
  expect(sc.annotations[1].y).toBeCloseTo(sc.left!.scale(16));
  expect(sc.annotations[2].x).toBeNull();
});

test('a band becomes upper and lower lines of equal length', () => {
  const s = series(
    [{ entity: 'sensor.a', type: 'line', show_min_max: true }],
    {},
    { 0: { v: [10, 12, 11, 13], step: 6 * HOUR } },
  );
  s[0].data.min = s[0].data.points.map((p) => ({ t: p.t, v: p.v - 2 }));
  s[0].data.max = s[0].data.points.map((p) => ({ t: p.t, v: p.v + 3 }));
  const sc = buildScene(input(s, { window: { from: T0, to: T0 + 18 * HOUR } }));
  const band = sc.series[0].band!;
  expect(band.upper).toHaveLength(4);
  expect(band.lower).toHaveLength(4);
  expect(band.upper[0].y).toBeLessThan(band.lower[0].y);
  expect(sc.left!.domain[1]).toBeGreaterThanOrEqual(16);
  expect(sc.left!.domain[0]).toBeLessThanOrEqual(8);
});

test('compare gives previous period pieces drawn with the same scales', () => {
  const s = series([{ entity: 'sensor.a', type: 'line' }], {}, { 0: { v: [10, 12, 14] } });
  s[0].prev = [10, 12, 14].map((v, i) => ({ t: T0 + i * 12 * HOUR, v: v + 10 }));
  const sc = buildScene(input(s));
  expect(sc.series[0].prevPieces[0]).toHaveLength(3);
  expect(sc.left!.domain[1]).toBeGreaterThanOrEqual(24);
  expect(sc.series[0].prevPieces[0][0].y).toBeLessThan(sc.series[0].pieces[0][0].y);
});

test('hit series carry value, time and pixel y of the drawn points, and tolerance from the step', () => {
  const sc = buildScene(
    input(
      series([{ entity: 'sensor.a', type: 'line' }], {}, { 0: { v: [1, 2, 3], step: 12 * HOUR } }),
    ),
  );
  const hit = sc.series[0].hit;
  expect(hit.pts.map((p) => p.v)).toEqual([1, 2, 3]);
  expect(hit.pts[1].t).toBe(T0 + 12 * HOUR);
  expect(hit.pts[2].y).toBeLessThan(hit.pts[0].y);
  expect(hit.tol).toBe(18 * HOUR);
});

test('markers: last, every point when few, none; value labels: last and extremes', () => {
  const pieces = [Array.from({ length: 5 }, (_, i) => ({ x: i, y: 10 - i }))];
  expect(markersOf(pieces, 'last')).toEqual({ markers: [], last: pieces[0][4] });
  expect(markersOf(pieces, 'all').markers).toHaveLength(5);
  expect(markersOf(pieces, 'none')).toEqual({ markers: [], last: null });
  const many = [Array.from({ length: MARKER_CAP + 1 }, (_, i) => ({ x: i, y: i }))];
  expect(markersOf(many, 'all').markers).toEqual([]);
  expect(markersOf([], 'last')).toEqual({ markers: [], last: null });
  const pts = [
    { x: 0, y: 5, v: 3 },
    { x: 1, y: 2, v: 9 },
    { x: 2, y: 8, v: 1 },
    { x: 3, y: 4, v: 5 },
  ];
  expect(valueLabelsOf(pts, 'none')).toEqual([]);
  expect(valueLabelsOf(pts, 'last')).toEqual([{ x: 3, y: 4, v: 5, kind: 'last' }]);
  expect(valueLabelsOf(pts, 'extremes').map((l) => [l.kind, l.v])).toEqual([
    ['min', 1],
    ['max', 9],
  ]);
  expect(valueLabelsOf([pts[0]], 'extremes').map((l) => l.kind)).toEqual(['max']);
  expect(valueLabelsOf([], 'last')).toEqual([]);
});

test('a marker series option overrides the chart wide mode', () => {
  const s = series([
    { entity: 'sensor.a', type: 'line', show_marker: true },
    { entity: 'sensor.b', type: 'line', show_marker: false },
  ]);
  const sc = buildScene(input(s, {}, { markers: 'none' }));
  expect(sc.series[0].markers).toHaveLength(5);
  expect(sc.series[1].last).toBeNull();
});

test('value labels reach the series geometry', () => {
  const sc = buildScene(
    input(
      series([{ entity: 'sensor.a', type: 'line' }], {}, { 0: { v: [1, 5, 2] } }),
      {},
      { valueLabels: 'extremes' },
    ),
  );
  expect(sc.series[0].labels.map((l) => l.v)).toEqual([1, 5]);
});

test('axes can be switched off: more room for the plot, no ticks needed', () => {
  const s = series([{ entity: 'sensor.a', type: 'line' }], {}, { 0: { v: [14, 20], unit: '°C' } });
  const on = buildScene(input(s));
  const off = buildScene(input(s, {}, { showAxes: false }));
  expect(off.plot.w).toBeGreaterThan(on.plot.w);
  expect(off.plot.h).toBeGreaterThan(on.plot.h);
});

test('twelve series are drawn together', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ entity: `sensor.s${i}`, type: 'line' }));
  const data = Object.fromEntries(rows.map((_, i) => [i, { v: [i, i + 1, i + 2], unit: 'W' }]));
  const sc = buildScene(input(series(rows, {}, data)));
  expect(sc.series).toHaveLength(12);
  expect(sc.left!.domain[1]).toBeGreaterThanOrEqual(13);
});

test('a tiny card keeps a usable plot', () => {
  const sc = buildScene(
    input(series([{ entity: 'sensor.a', type: 'line' }]), { size: { w: 60, h: 50 } }),
  );
  expect(sc.plot.w).toBeGreaterThanOrEqual(40);
  expect(sc.plot.h).toBeGreaterThanOrEqual(40);
});

test('a scene of 5000 raw points draws about one point per two pixels', () => {
  const s = series([{ entity: 'sensor.a', type: 'line' }]);
  s[0].data.points = Array.from({ length: 5000 }, (_, i) => ({
    t: T0 + i * 17_000,
    v: 100 + (i % 37),
  }));
  const sc = buildScene(
    input(s, { size: { w: 390, h: 240 }, window: { from: T0, to: T0 + 5000 * 17_000 } }),
  );
  expect(sc.series[0].pieces.flat().length).toBeLessThanOrEqual(195);
  expect(sc.series[0].pieces.flat().length).toBeGreaterThan(50);
});

test('x tick labels never touch: a year in a narrow plot keeps only the labels that fit', () => {
  const YEAR = 365 * 24 * HOUR;
  const sc = buildScene(
    input(series([{ entity: 'sensor.a', type: 'line' }]), {
      size: { w: 170, h: 200 },
      window: { from: T0, to: T0 + YEAR },
    }),
  );
  expect(sc.xTicks.length).toBeGreaterThanOrEqual(1);
  const font = OPTS.font;
  const edges = sc.xTicks.map((t) => {
    const w = t.label.length * font * 0.6;
    const left = t.anchor === 'start' ? t.x : t.anchor === 'end' ? t.x - w : t.x - w / 2;
    return { left, right: left + w };
  });
  for (let i = 1; i < edges.length; i++) expect(edges[i].left).toBeGreaterThan(edges[i - 1].right);
});
