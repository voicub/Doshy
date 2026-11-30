import { expect, test } from 'vitest';
import { fitFontSize, gridColumns } from '@/features/lovelace/domain/lovelace-misc-fit.utils';

test('short text gets the maximum, long text shrinks, never below the minimum', () => {
  expect(fitFontSize('7', 200, 100, { max: 40 })).toBe(40);
  const long = fitFontSize('123456789', 100, 100, { max: 40 });
  expect(long).toBeLessThan(20);
  expect(long).toBeGreaterThanOrEqual(10);
  expect(fitFontSize('x'.repeat(200), 100, 100, { min: 12 })).toBe(12);
});

test('the height limits the size too', () => {
  expect(fitFontSize('12', 400, 22, { max: 60 })).toBe(20);
});

test('degenerate input gives the minimum', () => {
  expect(fitFontSize('', 100, 100, { min: 9 })).toBe(9);
  expect(fitFontSize('12', 0, 100, { min: 9 })).toBe(9);
  expect(fitFontSize('12', 100, -4, { min: 9 })).toBe(9);
  expect(fitFontSize('12', Number.NaN, 100, { min: 9 })).toBe(9);
  expect(fitFontSize('12', 100, 100, { min: 30, max: 10 })).toBe(30);
});

test('columns fit the width or are fixed', () => {
  expect(gridColumns(390, 8, 120)).toEqual({ cols: 3, tileW: (390 - 16) / 3 });
  expect(gridColumns(100, 8, 120)).toEqual({ cols: 1, tileW: 100 });
  expect(gridColumns(390, 8, 120, 2)).toEqual({ cols: 2, tileW: 191 });
  expect(gridColumns(0, 8, 120).cols).toBe(1);
  expect(gridColumns(390, 8, 120, 0).cols).toBe(3);
  expect(gridColumns(1440, 8, 5).cols).toBeGreaterThan(1);
});
