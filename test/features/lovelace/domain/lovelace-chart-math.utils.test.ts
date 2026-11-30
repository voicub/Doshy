import { expect, test } from 'vitest';
import { areaPath, bandPath, linePath, linearScale, niceDomain, niceTicks, stackLayers, timeLabel, timeTicks } from '@/features/lovelace/domain/lovelace-chart-math.utils';

test('linear scale maps, inverts, and survives a flat domain', () => {
  const s = linearScale(0, 10, 100, 200);
  expect(s(0)).toBe(100);
  expect(s(10)).toBe(200);
  expect(s(5)).toBe(150);
  expect(s.invert(150)).toBe(5);
  expect(s.domain).toEqual([0, 10]);
  expect(linearScale(3, 3, 0, 10)(3)).toBe(5);
  expect(linearScale(0, 10, 5, 5).invert(5)).toBe(0);
});

test('nice ticks use 1, 2, 5 steps', () => {
  expect(niceTicks(0, 100, 5)).toEqual([0, 20, 40, 60, 80, 100]);
  expect(niceTicks(0, 1, 5)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
  expect(niceTicks(3, 3)).toEqual([3]);
  expect(niceTicks(10, 0, 5)).toEqual(niceTicks(0, 10, 5));
  expect(niceTicks(NaN, 1)).toEqual([]);
  expect(niceTicks(-50, 50, 4)).toContain(0);
});

test('nice domain covers the data, pads, and can pin zero', () => {
  const [a, b] = niceDomain(18.2, 24.7);
  expect(a).toBeLessThanOrEqual(18.2);
  expect(b).toBeGreaterThanOrEqual(24.7);
  expect(niceDomain(5, 9, { zero: true })[0]).toBe(0);
  expect(niceDomain(-5, -2, { zero: true })[1]).toBe(0);
  const [c, d] = niceDomain(7, 7);
  expect(c).toBeLessThan(7);
  expect(d).toBeGreaterThan(7);
  expect(niceDomain(NaN, 1)).toEqual([0, 1]);
});

test('time ticks sit on round boundaries', () => {
  const from = new Date(2026, 5, 1, 10, 7).getTime();
  const to = new Date(2026, 5, 1, 22, 3).getTime();
  const t = timeTicks(from, to, 6);
  expect(t.length).toBeGreaterThan(2);
  expect(t.every((x) => new Date(x).getMinutes() === 0)).toBe(true);
  expect(t.every((x) => x >= from && x <= to)).toBe(true);
  expect(timeTicks(10, 5)).toEqual([]);
  const days = timeTicks(new Date(2026, 5, 1).getTime(), new Date(2026, 6, 1).getTime(), 5);
  expect(days.every((x) => new Date(x).getHours() === 0)).toBe(true);
});

test('time labels suit the span', () => {
  const t = new Date(2026, 5, 3, 14, 30).getTime();
  expect(timeLabel(t, 3600_000, 'en')).toMatch(/14:30/);
  expect(timeLabel(t, 10 * 86_400_000, 'en')).toMatch(/Jun/);
  expect(timeLabel(t, 400 * 86_400_000, 'en')).toMatch(/Jun/);
});

test('paths: line, step, spline, area, band', () => {
  const p = [{ x: 0, y: 10 }, { x: 10, y: 0 }, { x: 20, y: 5 }];
  expect(linePath([])).toBe('');
  expect(linePath([{ x: 1, y: 2 }])).toBe('M1 2h0.01');
  expect(linePath(p)).toBe('M0 10L10 0L20 5');
  expect(linePath(p, 'step')).toBe('M0 10L10 10L10 0L20 0L20 5');
  expect(linePath(p, 'step-before')).toBe('M0 10L0 0L10 0L10 5L20 5');
  expect(linePath(p, 'spline')).toMatch(/^M0 10C/);
  expect(linePath(p.slice(0, 2), 'spline')).toBe('M0 10L10 0');
  expect(areaPath(p, 20)).toBe('M0 10L10 0L20 5L20 20L0 20Z');
  expect(areaPath([p[0]], 20)).toBe('');
  expect(bandPath(p, p.map((q) => ({ x: q.x, y: q.y + 3 })))).toBe('M0 10L10 0L20 5L20 8L10 3L0 13Z');
  expect(bandPath(p, p.slice(0, 2))).toBe('');
});

test('a monotone spline never overshoots a flat run', () => {
  const p = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 100 }, { x: 30, y: 100 }];
  const d = linePath(p, 'spline');
  const nums = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  const ys = nums.filter((_, i) => i % 2 === 1);
  expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...ys)).toBeLessThanOrEqual(100);
});

test('stacking accumulates layers and treats gaps as zero', () => {
  const s = stackLayers([[1, 2, null], [3, 4, 5]]);
  expect(s[0]).toEqual({ y0: [0, 0, 0], y1: [1, 2, 0] });
  expect(s[1]).toEqual({ y0: [1, 2, 0], y1: [4, 6, 5] });
  expect(stackLayers([])).toEqual([]);
});
