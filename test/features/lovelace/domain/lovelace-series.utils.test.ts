import { expect, test } from 'vitest';
import { HARD_CAP, MAX_POINTS, boundsOf, bucketize, counterDeltas, downsample, drawBudget, historyRows, lttb, medianStep, minMaxBuckets, nearestIndex, numericPoints, periodRange, requestKey, shiftPoints, splitGaps, stateSegments, statPoints, valueAt } from '@/features/lovelace/domain/lovelace-series.utils';

const pts = (...v: number[]) => v.map((value, i) => ({ t: i * 60_000, v: value }));

test('numeric points drop unavailable, unknown, text and sort', () => {
  const rows = [{ s: '3', lu: 1000 }, { s: 'unavailable', lu: 900 }, { s: 'x', lu: 1100 }, { s: '1', lu: 800 }, { s: '2,5', lu: 1200 }, { lu: 1300 }, { s: '4', lu: 'bad' }];
  const p = numericPoints(rows);
  expect(p.map((x) => x.v)).toEqual([1, 3, 2.5]);
  expect(p[0].t).toBe(800_000);
});

test('times in seconds, milliseconds or ISO text all read', () => {
  const p = numericPoints([{ s: '1', lu: 1_700_000_000.5 }, { s: '2', lu: 1_700_000_001_000 }, { s: '3', last_updated: '2023-11-14T22:13:22Z' }]);
  expect(p[0].t).toBe(1_700_000_000_500);
  expect(p[1].t).toBe(1_700_000_001_000);
  expect(p[2].t).toBe(Date.parse('2023-11-14T22:13:22Z'));
});

test('an attribute series carries the first row attributes forward (minimal answers)', () => {
  const p = numericPoints([{ s: 'heat', lu: 1, a: { current_temperature: 20 } }, { s: 'heat', lu: 2 }, { s: 'heat', lu: 3, a: { current_temperature: 21 } }], 'current_temperature');
  expect(p.map((x) => x.v)).toEqual([20, 20, 21]);
});

test('history rows for an entity, defensively', () => {
  expect(historyRows({ 'a.b': [{ s: '1' }] }, 'a.b')).toHaveLength(1);
  expect(historyRows({ 'a.b': 'x' }, 'a.b')).toEqual([]);
  expect(historyRows(null, 'a.b')).toEqual([]);
  expect(historyRows(undefined, 'a.b')).toEqual([]);
});

test('state segments run to the next row and the end, merge equal neighbours, clip to the window', () => {
  const rows = [{ s: 'off', lu: 0 }, { s: 'on', lu: 10 }, { s: 'on', lu: 20 }, { s: 'off', lu: 30 }];
  expect(stateSegments(rows, 5000, 60_000)).toEqual([
    { start: 5000, end: 10_000, state: 'off' },
    { start: 10_000, end: 30_000, state: 'on' },
    { start: 30_000, end: 60_000, state: 'off' },
  ]);
  expect(stateSegments([], 0, 10)).toEqual([]);
  expect(stateSegments([{ s: 'on', lu: 100 }], 0, 50_000)).toEqual([]);
});

test('statistics points read start times in ms or text, skip nulls', () => {
  const T = 1_700_000_000_000;
  const ans = { 'sensor.a': [{ start: T + 2000, mean: 2 }, { start: T + 1000, mean: 1 }, { start: T + 3000, mean: null }, { start: 'bad', mean: 9 }, { start: '2023-11-14T22:13:24Z', mean: 4 }] };
  expect(statPoints(ans, 'sensor.a', 'mean')).toEqual([{ t: T + 1000, v: 1 }, { t: T + 2000, v: 2 }, { t: Date.parse('2023-11-14T22:13:24Z'), v: 4 }]);
  expect(statPoints(ans, 'sensor.nope', 'mean')).toEqual([]);
  expect(statPoints(null, 'a', 'sum')).toEqual([]);
});

test('gaps split lines; the default limit follows the data', () => {
  const p = [{ t: 0, v: 1 }, { t: 60_000, v: 1 }, { t: 120_000, v: 1 }, { t: 100 * 60_000, v: 1 }, { t: 101 * 60_000, v: 1 }];
  expect(splitGaps(p).map((s) => s.length)).toEqual([3, 2]);
  expect(splitGaps(p, 1e12)).toHaveLength(1);
  expect(splitGaps([])).toEqual([]);
  expect(medianStep(p)).toBe(60_000);
  expect(medianStep(pts(1))).toBe(0);
});

test('bounds', () => {
  expect(boundsOf([])).toBeNull();
  expect(boundsOf(pts(2, 8, 5))).toEqual({ min: 2, max: 8, mean: 5, first: 2, last: 5, sum: 15, count: 3 });
});

test('lttb keeps the ends and the spikes, and never exceeds n', () => {
  const p = Array.from({ length: 1000 }, (_, i) => ({ t: i, v: i === 500 ? 100 : Math.sin(i / 50) }));
  const d = lttb(p, 50);
  expect(d).toHaveLength(50);
  expect(d[0]).toBe(p[0]);
  expect(d[49]).toBe(p[999]);
  expect(d.some((x) => x.v === 100)).toBe(true);
  expect(lttb(p, 2)).toHaveLength(1000);
  expect(lttb(p.slice(0, 10), 50)).toHaveLength(10);
});

test('min max buckets keep spikes and stay in time order', () => {
  const p = Array.from({ length: 400 }, (_, i) => ({ t: i, v: i === 123 ? 900 : i === 310 ? -50 : 5 }));
  const d = minMaxBuckets(p, 40);
  expect(d.length).toBeLessThanOrEqual(48);
  expect(d.some((x) => x.v === 900)).toBe(true);
  expect(d.some((x) => x.v === -50)).toBe(true);
  expect(d.every((x, i) => i === 0 || x.t >= d[i - 1].t)).toBe(true);
  expect(minMaxBuckets(p.slice(0, 5), 40)).toHaveLength(5);
});

test('the draw budget follows the width but is capped', () => {
  expect(drawBudget(10)).toBe(24);
  expect(drawBudget(400)).toBe(200);
  expect(drawBudget(100000)).toBe(MAX_POINTS);
  expect(HARD_CAP).toBeGreaterThan(MAX_POINTS);
  const big = Array.from({ length: 20000 }, (_, i) => ({ t: i, v: Math.sin(i) }));
  expect(downsample(big, 390).length).toBeLessThanOrEqual(195);
  expect(downsample(big, 390, 'minmax').length).toBeLessThanOrEqual(200);
});

test('buckets aggregate, leave empty ones null, and cap their count', () => {
  const p = [{ t: 0, v: 1 }, { t: 5, v: 3 }, { t: 25, v: 10 }];
  const b = bucketize(p, 0, 30, 10, 'mean');
  expect(b.map((x) => x.v)).toEqual([2, null, 10]);
  expect(bucketize(p, 0, 30, 10, 'sum').map((x) => x.v)).toEqual([4, null, 10]);
  expect(bucketize(p, 0, 30, 10, 'max')[0].v).toBe(3);
  expect(bucketize(p, 0, 30, 10, 'min')[0].v).toBe(1);
  expect(bucketize(p, 0, 30, 10, 'first')[0].v).toBe(1);
  expect(bucketize(p, 0, 30, 10, 'last')[0].v).toBe(3);
  expect(bucketize(p, 0, 30, 10, 'count')[0].v).toBe(2);
  expect(bucketize(p, 0, 30, 20, 'delta')[0].v).toBe(2);
  expect(bucketize(p, 30, 0, 10, 'mean')).toEqual([]);
  expect(bucketize(p, 0, 30, 0, 'mean')).toEqual([]);
  expect(bucketize(p, 0, 1e9, 1, 'mean')).toHaveLength(2000);
});

test('counter deltas: the rise per bucket, a meter reset counts as zero', () => {
  const p = [{ t: 0, v: 100 }, { t: 10, v: 110 }, { t: 20, v: 5 }, { t: 30, v: 15 }];
  expect(counterDeltas(p, 0, 40, 10).map((x) => x.v)).toEqual([0, 10, 0, 10]);
  expect(counterDeltas([], 0, 20, 10).map((x) => x.v)).toEqual([null, null]);
});

test('periods: windows, buckets, statistics periods, previous offset', () => {
  const now = Date.UTC(2026, 5, 1, 12);
  const day = periodRange('day', now);
  expect(day.to).toBe(now);
  expect(day.to - day.from).toBe(86_400_000);
  expect(day.statPeriod).toBe('hour');
  expect(periodRange('hour', now).statPeriod).toBe('5minute');
  expect(periodRange('month', now).statPeriod).toBe('day');
  expect(periodRange('year', now).statPeriod).toBe('week');
  const prev = periodRange('week', now, 1);
  expect(prev.to).toBe(now - 7 * 86_400_000);
  expect(prev.label).toContain('previous');
  expect(shiftPoints(pts(1, 2), 100)[1].t).toBe(60_100);
});

test('value at a time interpolates, outside is null; nearest index', () => {
  const p = [{ t: 0, v: 0 }, { t: 10, v: 10 }, { t: 20, v: 0 }];
  expect(valueAt(p, 5)).toBe(5);
  expect(valueAt(p, 10)).toBe(10);
  expect(valueAt(p, -1)).toBeNull();
  expect(valueAt(p, 21)).toBeNull();
  expect(valueAt([], 1)).toBeNull();
  expect(nearestIndex(p, 12)).toBe(1);
  expect(nearestIndex(p, 16)).toBe(2);
  expect(nearestIndex([], 1)).toBe(-1);
  expect(nearestIndex(p, -100)).toBe(0);
});

test('request keys are stable inside a minute and order independent', () => {
  expect(requestKey('h', ['b', 'a'], 1000, 61_000)).toBe(requestKey('h', ['a', 'b'], 1500, 61_999));
  expect(requestKey('h', ['a'], 0, 120_000)).not.toBe(requestKey('h', ['a'], 0, 60_000));
});
