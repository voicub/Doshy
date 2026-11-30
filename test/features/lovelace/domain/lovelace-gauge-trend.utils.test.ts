import { expect, test } from 'vitest';
import {
  deltaOf,
  nearestMark,
  percentChange,
  pointText,
  sparkGeometry,
  summarize,
  trendOf,
  valueAround,
} from '@/features/lovelace/domain/lovelace-gauge-trend.utils';

const pts = (vs: number[]) => vs.map((v, i) => ({ t: i * 1000, v }));

test('delta and percent change', () => {
  expect(deltaOf(12, 10)).toBe(2);
  expect(deltaOf(null, 10)).toBeNull();
  expect(deltaOf(NaN, 10)).toBeNull();
  expect(percentChange(12, 10)).toBe(20);
  expect(percentChange(5, 10)).toBe(-50);
  expect(percentChange(-5, -10)).toBe(50);
  expect(percentChange(5, 0)).toBeNull();
  expect(percentChange(5, null)).toBeNull();
});

test('trendOf honours the tolerance', () => {
  expect(trendOf(3)).toBe('up');
  expect(trendOf(-3)).toBe('down');
  expect(trendOf(0.2, 0.5)).toBe('flat');
  expect(trendOf(null)).toBe('flat');
});

test('valueAround interpolates and falls back to the nearest end', () => {
  const p = pts([0, 10]);
  expect(valueAround(p, 500)).toBe(5);
  expect(valueAround(p, -100)).toBe(0);
  expect(valueAround(p, 9999)).toBe(10);
  expect(valueAround([], 5)).toBeNull();
});

test('summarize', () => {
  expect(summarize(pts([3, 1, 5]))).toEqual({
    min: 1,
    max: 5,
    avg: 3,
    first: 3,
    last: 5,
    count: 3,
  });
  expect(summarize([])).toBeNull();
});

test('sparkGeometry draws a line, an area and the extremes inside the box', () => {
  const g = sparkGeometry(pts([1, 5, 2, 8, 3]), 100, 40);
  expect(g.line.startsWith('M')).toBe(true);
  expect(g.area.endsWith('Z')).toBe(true);
  expect(g.hi?.v).toBe(8);
  expect(g.lo?.v).toBe(1);
  expect(g.hi!.y).toBeLessThan(g.lo!.y);
  expect(g.marks.every((m) => m.x >= 0 && m.x <= 100 && m.y >= 0 && m.y <= 40)).toBe(true);
  expect(g.last?.x).toBe(97);
});

test('sparkGeometry copes with no, one and flat points and bad boxes', () => {
  expect(sparkGeometry([], 100, 40).line).toBe('');
  expect(sparkGeometry(pts([1, 2]), 0, 40).marks).toEqual([]);
  const one = sparkGeometry(pts([4]), 100, 40);
  expect(one.marks).toHaveLength(1);
  expect(one.last?.x).toBe(50);
  const flat = sparkGeometry(pts([3, 3, 3]), 100, 40);
  expect(flat.marks[0].y).toBeCloseTo(20, 0);
  expect(flat.line).not.toContain('NaN');
});

test('sparkGeometry bars start at a zero baseline and stay inside the box', () => {
  const g = sparkGeometry(pts(Array.from({ length: 60 }, (_, i) => i)), 120, 40, { mode: 'bars' });
  expect(g.bars.length).toBeGreaterThan(4);
  expect(g.domain[0]).toBe(0);
  expect(g.bars.every((b) => b.h >= 1 && b.y >= 0 && b.y + b.h <= 40.01)).toBe(true);
  expect(g.line).toBe('');
});

test('sparkGeometry handles negative bars', () => {
  const g = sparkGeometry(pts([-5, 5, -2, 8]), 100, 40, { mode: 'bars' });
  expect(g.domain[0]).toBe(-5);
  expect(g.bars.length).toBeGreaterThan(0);
});

test('nearestMark finds the closest x', () => {
  const m = [
    { x: 0, y: 0 },
    { x: 50, y: 0 },
    { x: 100, y: 0 },
  ];
  expect(nearestMark(m, 60)).toBe(1);
  expect(nearestMark(m, 999)).toBe(2);
  expect(nearestMark([], 5)).toBe(-1);
});

test('pointText gives the value and a time line', () => {
  const t = Date.UTC(2026, 0, 5, 14, 30);
  expect(pointText(t, '21 C', 'day', 'en').startsWith('21 C\n')).toBe(true);
  expect(pointText(t, '21 C', 'week', 'en').split('\n')[1]).toContain('Jan');
  expect(pointText(NaN, 'x', 'day', 'en').startsWith('x\n')).toBe(true);
});
