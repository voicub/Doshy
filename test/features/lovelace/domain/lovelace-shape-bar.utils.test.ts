import { expect, test } from 'vitest';
import {
  bulletBands,
  commonScale,
  defaultBands,
  fraction,
  gridTicks,
  rankRows,
  stackSegments,
} from '@/features/lovelace/domain/lovelace-shape-bar.utils';

test('fraction places a value on the scale', () => {
  expect(fraction(50, 0, 100)).toBe(0.5);
  expect(fraction(-1, 0, 100)).toBe(0);
  expect(fraction(500, 0, 100)).toBe(1);
  expect(fraction(null, 0, 100)).toBe(0);
  expect(fraction(Number.NaN, 0, 100)).toBe(0);
  expect(fraction(5, 3, 3)).toBe(0);
  expect(fraction(0, -50, 50)).toBe(0.5);
});

test('commonScale rounds the largest value up unless a max is given', () => {
  expect(commonScale([30, 70, null])).toEqual({ min: 0, max: 80 });
  expect(commonScale([30, 70], { max: 100 })).toEqual({ min: 0, max: 100 });
  expect(commonScale([], {})).toEqual({ min: 0, max: 1 });
  expect(commonScale([0, 0])).toEqual({ min: 0, max: 1 });
  expect(commonScale([5], { min: 10 })).toEqual({ min: 10, max: 11 });
  expect(commonScale([1], { max: -5 })).toEqual({ min: 0, max: 1 });
  expect(commonScale([-20, -5], { min: -30 }).max).toBeGreaterThan(-30);
});

test('rankRows sorts, cuts, numbers and puts missing last', () => {
  const rows = [
    { n: 'a', value: 2 },
    { n: 'b', value: null },
    { n: 'c', value: 9 },
    { n: 'd', value: 5 },
  ];
  expect(rankRows(rows, 'desc').map((r) => `${r.rank}${r.n}`)).toEqual(['1c', '2d', '3a', '4b']);
  expect(rankRows(rows, 'asc').map((r) => r.n)).toEqual(['a', 'd', 'c', 'b']);
  expect(rankRows(rows, 'none').map((r) => r.n)).toEqual(['a', 'b', 'c', 'd']);
  expect(rankRows(rows, 'desc', 2).map((r) => r.n)).toEqual(['c', 'd']);
  expect(rankRows(rows, 'desc', 0)).toHaveLength(4);
  expect(rankRows([], 'desc', 3)).toEqual([]);
  expect(rankRows(rows, 'desc', 99)).toHaveLength(4);
});

test('stackSegments run one after the other and stop at the scale end', () => {
  expect(stackSegments([25, 25, 50], 0, 100)).toEqual([
    { from: 0, to: 0.25 },
    { from: 0.25, to: 0.5 },
    { from: 0.5, to: 1 },
  ]);
  const over = stackSegments([80, 80], 0, 100);
  expect(over[1]).toEqual({ from: 0.8, to: 1 });
  expect(stackSegments([Number.NaN, 10], 0, 100)[1].from).toBe(0);
  expect(stackSegments([], 0, 100)).toEqual([]);
  expect(stackSegments([10], 50, 150)[0].to).toBe(0.1);
});

test('bulletBands sort, clamp and skip empty ranges', () => {
  const b = bulletBands(
    [{ to: 90, color: 'g' }, { to: 30 }, { to: 60 }, { to: 60 }, { to: 500 }, { to: Number.NaN }],
    0,
    100,
  );
  expect(b.map((x) => [x.from, x.to])).toEqual([
    [0, 0.3],
    [0.3, 0.6],
    [0.6, 0.9],
    [0.9, 1],
  ]);
  expect(b[2].color).toBe('g');
  expect(b[0].color).toBeUndefined();
  expect(bulletBands([], 0, 100)).toEqual([]);
  expect(bulletBands([{ to: -5 }], 0, 100)).toEqual([]);
  expect(defaultBands(0, 90).map((x) => x.to)).toEqual([30, 60, 90]);
});

test('gridTicks stay inside the scale', () => {
  const t = gridTicks(0, 100);
  expect(t[0]).toEqual({ value: 0, at: 0 });
  expect(t[t.length - 1]).toEqual({ value: 100, at: 1 });
  expect(gridTicks(3, 3)).toEqual([{ value: 3, at: 0 }]);
  expect(gridTicks(Number.NaN, 5)).toEqual([]);
});
