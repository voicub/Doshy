import { expect, test } from 'vitest';
import {
  axisRange,
  fullTimeLabel,
  niceStep,
  textWidth,
  tickCount,
  tickLabels,
  xTickLabel,
} from '@/features/lovelace/domain/lovelace-chart-axes.utils';

const DAY = 86_400_000;

test('niceStep gives 1, 2, 5 or 10 times a power of ten', () => {
  expect(niceStep(100, 5)).toBe(20);
  expect(niceStep(880, 4)).toBe(500);
  expect(niceStep(1, 4)).toBe(0.5);
  expect(niceStep(0.07, 5)).toBeCloseTo(0.02);
  expect(niceStep(0, 5)).toBe(0);
  expect(niceStep(Number.NaN, 5)).toBe(0);
  expect(niceStep(-3, 5)).toBe(0);
});

test('axisRange ends on whole ticks with a little room', () => {
  const r = axisRange({ lo: 14.2, hi: 22.4, count: 5 });
  expect(r.domain[0]).toBeLessThanOrEqual(14.2);
  expect(r.domain[1]).toBeGreaterThanOrEqual(22.4);
  expect(r.ticks[0]).toBe(r.domain[0]);
  expect(r.ticks[r.ticks.length - 1]).toBe(r.domain[1]);
  const step = r.ticks[1] - r.ticks[0];
  for (const t of r.ticks) expect(Math.abs(t / step - Math.round(t / step))).toBeLessThan(1e-9);
});

test('axisRange keeps the baseline at zero when asked, with no room below it', () => {
  const r = axisRange({ lo: 120, hi: 880, zero: true, count: 4 });
  expect(r.domain[0]).toBe(0);
  expect(r.ticks[0]).toBe(0);
  expect(r.domain[1]).toBeGreaterThanOrEqual(880);
  const neg = axisRange({ lo: -300, hi: 200, zero: true, count: 4 });
  expect(neg.domain[0]).toBeLessThanOrEqual(-300);
  expect(neg.ticks).toContain(0);
  const allNegative = axisRange({ lo: -50, hi: -10, zero: true, count: 4 });
  expect(allNegative.domain[1]).toBe(0);
});

test('axisRange gives a flat series a range, and no data a unit range', () => {
  const flat = axisRange({ lo: 5, hi: 5 });
  expect(flat.domain[0]).toBeLessThan(5);
  expect(flat.domain[1]).toBeGreaterThan(5);
  const none = axisRange({ lo: Infinity, hi: -Infinity });
  expect(none.domain[1]).toBeGreaterThan(none.domain[0]);
  expect(none.ticks.length).toBeGreaterThan(1);
});

test('axisRange: the limits win, a limit that flips the range is ignored', () => {
  const r = axisRange({ lo: 14, hi: 22, min: 0, max: 30, count: 5 });
  expect(r.domain).toEqual([0, 30]);
  expect(r.ticks[0]).toBe(0);
  expect(axisRange({ lo: 14, hi: 22, min: 40, max: 30 }).domain[1]).toBeGreaterThan(
    axisRange({ lo: 14, hi: 22, min: 40, max: 30 }).domain[0],
  );
  expect(axisRange({ lo: 14, hi: 22, max: 18, count: 5 }).domain[1]).toBe(18);
  expect(axisRange({ lo: 14, hi: 22, min: 16, count: 5 }).domain[0]).toBe(16);
});

test('axisRange: a range of 6 to 94 still has ticks between the ends', () => {
  const r = axisRange({ lo: 6.1, hi: 93.9, count: 4 });
  expect(r.ticks.length).toBeGreaterThanOrEqual(3);
});

test('axisRange ticks are free of float noise', () => {
  const r = axisRange({ lo: 0.1, hi: 0.7, count: 6 });
  for (const t of r.ticks) expect(String(t).length).toBeLessThan(8);
});

test('tickCount follows the height', () => {
  expect(tickCount(50)).toBe(3);
  expect(tickCount(180)).toBe(4);
  expect(tickCount(2000)).toBe(8);
});

test('tickLabels use the same decimals on every tick, compact for big values, the config wins', () => {
  expect(tickLabels([0, 0.5, 1, 1.5])).toEqual(['0', '0.5', '1', '1.5']);
  expect(tickLabels([0, 20, 40])).toEqual(['0', '20', '40']);
  expect(tickLabels([0, 5000, 10000, 15000])).toEqual(['0', '5k', '10k', '15k']);
  expect(tickLabels([0, 5, 10], 2)).toEqual(['0', '5', '10']);
  expect(tickLabels([0.25, 0.5], 2)).toEqual(['0.25', '0.5']);
  expect(tickLabels([])).toEqual([]);
  expect(tickLabels([7])).toEqual(['7']);
});

test('xTickLabel suits the span', () => {
  const t = Date.parse('2026-03-04T15:30:00');
  expect(xTickLabel(t, DAY)).toMatch(/15:30/);
  expect(xTickLabel(t, 7 * DAY, 'en')).toMatch(/Wed/);
  expect(xTickLabel(t, 30 * DAY, 'en')).toMatch(/Mar/);
  expect(xTickLabel(t, 365 * DAY, 'en')).toMatch(/2026|26/);
});

test('fullTimeLabel adds the date once the span is longer than a day', () => {
  const t = Date.parse('2026-03-04T15:30:00');
  expect(fullTimeLabel(t, DAY)).toBe('15:30');
  expect(fullTimeLabel(t, 7 * DAY, 'en')).toMatch(/Wed.*15:30/);
  expect(fullTimeLabel(t, 365 * DAY, 'en')).toMatch(/2026/);
});

test('textWidth estimates from the longest label', () => {
  expect(textWidth(['1', '1000', '20'], 10)).toBe(24);
  expect(textWidth([], 10)).toBe(0);
});
