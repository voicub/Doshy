import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  MAX_DRAW_POINTS,
  axisTicks,
  alignOnGrid,
  areaPath,
  arcPath,
  bandPath,
  downsample,
  fraction,
  linePath,
  linearScale,
  lttb,
  minMaxAvg,
  nearestIndex,
  niceTicks,
  sameUnit,
  polar,
  stackLayers,
  stepPath,
  tickLabel,
  timeGrid,
  timeTicks,
  trendOf,
  valueAt,
  yDomain,
  zoneOf,
  type Pt,
} from '@/features/mobile/domain/charts.utils';

const nums = (d: string) => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

test('linearScale maps both ways and survives a flat domain', () => {
  const s = linearScale(10, 20, 0, 100);
  assert.equal(s(15), 50);
  assert.equal(s.invert(25), 12.5);
  const flat = linearScale(5, 5, 0, 80);
  assert.equal(flat(5), 40);
  assert.ok(Number.isFinite(flat.invert(10)));
});

test('niceTicks covers the data with round steps', () => {
  const { ticks, lo, hi } = niceTicks(3.2, 97, 4);
  assert.ok(lo <= 3.2 && hi >= 97);
  assert.ok(
    ticks.every((t, i) => i === 0 || t > ticks[i - 1]) &&
      ticks[0] === lo &&
      ticks[ticks.length - 1] === hi,
  );
  assert.deepEqual(ticks, [0, 50, 100]);
  const flat = niceTicks(7, 7);
  assert.ok(flat.lo < 7 && flat.hi > 7);
});

test('timeTicks land on local clock boundaries inside the range', () => {
  const to = new Date(2026, 5, 10, 14, 17).getTime();
  const from = to - 24 * 3_600_000;
  const ticks = timeTicks(from, to, 5);
  assert.ok(ticks.length >= 3 && ticks.every((t) => t >= from && t <= to));
  assert.ok(ticks.every((t) => new Date(t).getMinutes() === 0));
});

test('lttb keeps first, last and the peak, and never returns more than asked', () => {
  const pts: Pt[] = Array.from({ length: 1000 }, (_, i) => ({
    x: i,
    y: i === 503 ? 100 : Math.sin(i / 20),
  }));
  const out = lttb(pts, 60);
  assert.equal(out.length, 60);
  assert.equal(out[0], pts[0]);
  assert.equal(out[59], pts[999]);
  assert.ok(
    out.some((p) => p.y === 100),
    'a lone spike survives downsampling',
  );
  assert.ok(out.every((p, i) => i === 0 || p.x > out[i - 1].x));
  assert.deepEqual(lttb(pts.slice(0, 10), 60), pts.slice(0, 10));
});

test('downsample drops non-finite values and caps at MAX_DRAW_POINTS', () => {
  const t = Array.from({ length: 500 }, (_, i) => i);
  const v = t.map((i) => (i === 7 ? NaN : i % 13));
  const out = downsample(t, v);
  assert.ok(out.length <= MAX_DRAW_POINTS);
  assert.ok(out.every((p) => Number.isFinite(p.y)));
});

test('linePath: straight and monotone-smoothed; smoothing never overshoots the data', () => {
  const pts: Pt[] = [
    { x: 0, y: 10 },
    { x: 10, y: 10 },
    { x: 20, y: 0 },
    { x: 30, y: 0 },
    { x: 40, y: 5 },
  ];
  assert.equal(linePath(pts), 'M0 10L10 10L20 0L30 0L40 5');
  const d = linePath(pts, true);
  assert.ok(d.startsWith('M0 10C'));
  const ys = nums(d.replace(/^M[\d.-]+ [\d.-]+/, '')).filter((_, i) => i % 2 === 1);
  assert.ok(
    ys.every((y) => y >= 0 && y <= 10),
    `control points stay inside 0..10: ${ys}`,
  );
  assert.equal(linePath([]), '');
  assert.ok(linePath([{ x: 3, y: 4 }]).startsWith('M3 4'));
});

test('paths ignore repeated x so a chart never divides by zero', () => {
  const d = linePath(
    [
      { x: 0, y: 0 },
      { x: 0, y: 5 },
      { x: 10, y: 5 },
    ],
    true,
  );
  assert.ok(!d.includes('NaN') && !d.includes('Infinity'));
});

test('stepPath holds a value until the next sample; areaPath closes to the baseline', () => {
  const pts: Pt[] = [
    { x: 0, y: 8 },
    { x: 10, y: 2 },
    { x: 20, y: 6 },
  ];
  assert.equal(stepPath(pts), 'M0 8H10V2H20V6');
  assert.equal(areaPath(pts, 10, { steps: true }), 'M0 8H10V2H20V6L20 10L0 10Z');
  assert.equal(areaPath([pts[0]], 10), '');
});

test('bandPath is a closed shape between two curves', () => {
  const up: Pt[] = [
    { x: 0, y: 2 },
    { x: 10, y: 3 },
  ];
  const lo: Pt[] = [
    { x: 0, y: 8 },
    { x: 10, y: 8 },
  ];
  assert.equal(bandPath(up, lo), 'M0 2L10 3L10 8L0 8Z');
});

test('valueAt interpolates or holds, and says nothing before the first sample', () => {
  const t = [0, 10, 20];
  const v = [0, 10, 0];
  assert.equal(valueAt(t, v, 5), 5);
  assert.equal(valueAt(t, v, 5, 'hold'), 0);
  assert.equal(valueAt(t, v, -1), undefined);
  assert.equal(valueAt(t, v, 99), 0);
});

test('stackLayers adds up in order and treats a late series as zero', () => {
  const grid = timeGrid(0, 20, 3);
  const cols = alignOnGrid(
    [
      { t: [0, 20], v: [1, 3] },
      { t: [10, 20], v: [5, 5] },
    ],
    grid,
  );
  assert.deepEqual(cols, [
    [1, 2, 3],
    [0, 5, 5],
  ]);
  const [a, b] = stackLayers(cols);
  assert.deepEqual(a.y1, [1, 2, 3]);
  assert.deepEqual(b.y0, [1, 2, 3]);
  assert.deepEqual(b.y1, [1, 7, 8]);
  assert.deepEqual(stackLayers([[-4, 2]])[0].y1, [0, 2]);
});

test('nearestIndex snaps the scrub to the closest sample', () => {
  const xs = [0, 10, 30, 100];
  assert.equal(nearestIndex(xs, -5), 0);
  assert.equal(nearestIndex(xs, 4), 0);
  assert.equal(nearestIndex(xs, 6), 1);
  assert.equal(nearestIndex(xs, 20), 1);
  assert.equal(nearestIndex(xs, 21), 2);
  assert.equal(nearestIndex(xs, 1e9), 3);
  assert.equal(nearestIndex([], 3), -1);
});

test('minMaxAvg and yDomain', () => {
  assert.deepEqual(minMaxAvg([2, 4, 9]), { min: 2, max: 9, avg: 5 });
  assert.equal(minMaxAvg([]), null);
  assert.deepEqual(yDomain([3, 8], false), [3, 8]);
  assert.deepEqual(yDomain([3, 8], true), [0, 8]);
  assert.deepEqual(yDomain([], true), [0, 1]);
});

test('trendOf ignores wobble and sees real movement', () => {
  assert.equal(trendOf([1, 5, 1, 5, 1.1]), 'flat');
  assert.equal(trendOf([1, 2, 3, 4]), 'up');
  assert.equal(trendOf([9, 7, 4]), 'down');
  assert.equal(trendOf([4]), 'flat');
});

test('gauge maths: fraction clamps, zones split by percent, arcs flag long sweeps', () => {
  assert.equal(fraction(50, 0, 100), 0.5);
  assert.equal(fraction(-5, 0, 100), 0);
  assert.equal(fraction(500, 0, 100), 1);
  assert.equal(fraction(5, 10, 10), 0);
  assert.equal(zoneOf(0.1, 33, 66), 0);
  assert.equal(zoneOf(0.33, 33, 66), 1);
  assert.equal(zoneOf(0.66, 33, 66), 2);
  const top = polar(50, 50, 40, 0);
  assert.deepEqual([top.x, top.y], [50, 10]);
  assert.match(arcPath(50, 50, 40, -120, 120), /A40 40 0 1 1/);
  assert.match(arcPath(50, 50, 40, -120, -60), /A40 40 0 0 1/);
  assert.equal(arcPath(50, 50, 40, 10, 10), '');
  assert.ok(arcPath(50, 50, 40, 0, 360).length > 0, 'a full turn still draws');
});

test('sameUnit: equal units share an axis, a bare degree sign joins any temperature', () => {
  assert.ok(sameUnit('W', 'W') && sameUnit('°', '°C') && sameUnit('°F', '°'));
  assert.ok(!sameUnit('°C', '°F') && !sameUnit('W', 'kW') && !sameUnit('%', '°'));
});

test('axisTicks: clock times for a day, local midnights a few days apart for a month', () => {
  const to = new Date(2026, 5, 20, 15, 10).getTime();
  const day = axisTicks(to - 24 * 3_600_000, to, 5);
  assert.ok(day.length >= 3 && day.length <= 6);
  const month = axisTicks(new Date(2026, 4, 21, 15, 10).getTime(), to, 5);
  assert.ok(month.length >= 3 && month.length <= 6, `${month.length} ticks`);
  assert.ok(
    month.every((t) => {
      const d = new Date(t);
      return d.getHours() === 0 && d.getMinutes() === 0;
    }),
  );
  assert.ok(month.every((t, i) => i === 0 || t > month[i - 1]));
});

test('tick labels are short but never merge neighbours', () => {
  assert.deepEqual(
    [0, 500, 1000, 1500].map((n) => tickLabel(n, 500)),
    ['0', '500', '1k', '1.5k'],
  );
  assert.deepEqual(
    [995, 1000, 1005].map((n) => tickLabel(n, 5)),
    ['995', '1000', '1005'],
  );
  assert.deepEqual(
    [10000, 20000].map((n) => tickLabel(n, 10000)),
    ['10k', '20k'],
  );
  assert.equal(tickLabel(12500, 500), '12.5k');
  assert.equal(tickLabel(0.456), '0.46');
});
