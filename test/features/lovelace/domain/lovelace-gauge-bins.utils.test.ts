import { expect, test } from 'vitest';
import {
  autoBinCount,
  computeBins,
  cumulativeShares,
  dayProfile,
  mean,
  median,
  niceStep,
  normalCurve,
  percentile,
  sortedValues,
  stddev,
} from '@/features/lovelace/domain/lovelace-gauge-bins.utils';

test('statistics of a list', () => {
  const s = sortedValues([5, 1, NaN, 3, 2, 4]);
  expect(s).toEqual([1, 2, 3, 4, 5]);
  expect(mean(s)).toBe(3);
  expect(median(s)).toBe(3);
  expect(median([1, 2, 3, 4])).toBe(2.5);
  expect(percentile(s, 0)).toBe(1);
  expect(percentile(s, 100)).toBe(5);
  expect(percentile(s, 25)).toBe(2);
  expect(percentile(s, 250)).toBe(5);
  expect(percentile([], 50)).toBeNull();
  expect(mean([])).toBeNull();
  expect(stddev([2, 4, 4, 4, 5, 5, 7, 9])).toBe(2);
  expect(stddev([3])).toBe(0);
  expect(stddev([])).toBeNull();
});

test('niceStep rounds up to 1, 2, 5 times a power of ten', () => {
  expect(niceStep(0.13)).toBe(0.2);
  expect(niceStep(3)).toBe(5);
  expect(niceStep(7)).toBe(10);
  expect(niceStep(20)).toBe(20);
  expect(niceStep(0)).toBe(1);
  expect(niceStep(NaN)).toBe(1);
});

test('autoBinCount stays between 5 and 40 and copes with flat data', () => {
  expect(autoBinCount([])).toBe(1);
  expect(autoBinCount([4, 4, 4])).toBe(1);
  const wide = Array.from({ length: 5000 }, (_, i) => i % 97);
  expect(autoBinCount(sortedValues(wide))).toBeLessThanOrEqual(40);
  expect(autoBinCount([1, 2])).toBeGreaterThanOrEqual(5);
});

test('computeBins by count splits the range evenly and includes the maximum', () => {
  const r = computeBins([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], { count: 5 });
  expect(r.bins).toHaveLength(5);
  expect(r.bins.map((b) => b.count)).toEqual([2, 2, 2, 2, 3]);
  expect(r.total).toBe(11);
  expect(r.bins.reduce((s, b) => s + b.share, 0)).toBeCloseTo(1);
});

test('computeBins by width aligns to the width', () => {
  const r = computeBins([12, 13, 27, 31], { width: 10 });
  expect(r.from).toBe(10);
  expect(r.bins.map((b) => b.count)).toEqual([2, 1, 1]);
  expect(r.width).toBe(10);
});

test('computeBins automatic gives round edges', () => {
  const r = computeBins(Array.from({ length: 200 }, (_, i) => 10 + (i % 50) * 0.37));
  expect(r.bins.length).toBeGreaterThanOrEqual(3);
  expect(r.bins.reduce((s, b) => s + b.count, 0)).toBe(200);
  expect(r.from % r.width).toBeCloseTo(0, 6);
});

test('computeBins clips to min and max and handles empty and flat data', () => {
  const r = computeBins([1, 5, 9, 50, -4], { min: 0, max: 10, count: 2 });
  expect(r.total).toBe(3);
  expect(r.bins.map((b) => b.count)).toEqual([1, 2]);
  expect(computeBins([]).bins).toEqual([]);
  expect(computeBins([NaN]).bins).toEqual([]);
  const flat = computeBins([7, 7, 7]);
  expect(flat.bins).toHaveLength(1);
  expect(flat.bins[0].count).toBe(3);
});

test('computeBins never makes more than 200 bins', () => {
  expect(computeBins([0, 1e6], { width: 1 }).bins.length).toBeLessThanOrEqual(200);
  expect(computeBins([0, 1e6], { count: 9999 }).bins).toHaveLength(200);
});

test('cumulativeShares ends at 1', () => {
  const r = computeBins([1, 2, 3, 4], { count: 2 });
  const c = cumulativeShares(r.bins);
  expect(c[0]).toBe(0.5);
  expect(c[c.length - 1]).toBeCloseTo(1);
});

test('normalCurve peaks at the mean and scales with the data', () => {
  const c = normalCurve(5, 1, 0, 10, 1, 100, 101);
  const peak = c.reduce((m, p) => (p.y > m.y ? p : m));
  expect(peak.x).toBe(5);
  expect(peak.y).toBeCloseTo(39.89, 1);
  expect(normalCurve(5, 0, 0, 10, 1, 100)).toEqual([]);
  expect(normalCurve(5, 1, 3, 3, 1, 100)).toEqual([]);
});

test('dayProfile averages by hour of day', () => {
  const H = 3_600_000;
  const utc = (t: number) => new Date(t).getUTCHours();
  const p = dayProfile(
    [
      { t: 0, v: 10 },
      { t: 24 * H, v: 20 },
      { t: 5 * H, v: 4 },
      { t: 5 * H, v: NaN },
    ],
    utc,
  );
  expect(p).toHaveLength(24);
  expect(p[0]).toMatchObject({ mean: 15, min: 10, max: 20, count: 2 });
  expect(p[5].mean).toBe(4);
  expect(p[7].mean).toBeNull();
  expect(dayProfile([], utc).every((b) => b.count === 0)).toBe(true);
});
