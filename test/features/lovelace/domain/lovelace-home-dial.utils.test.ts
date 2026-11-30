import { expect, test } from 'vitest';
import {
  bumpValue,
  dialArcPath,
  dialPoint,
  dialShape,
  holdRepeatDelay,
  moveHandle,
  nearestHandle,
  snapToStep,
  stepDecimals,
  valueAtFraction,
  DIAL_CENTER,
  DIAL_RADIUS,
} from '@/features/lovelace/domain/lovelace-home-dial.utils';

test('step decimals', () => {
  expect([
    stepDecimals(0.5),
    stepDecimals(1),
    stepDecimals(0.25),
    stepDecimals(0.1),
    stepDecimals(0),
    stepDecimals(Number.NaN),
  ]).toEqual([1, 0, 2, 1, 0, 0]);
});

test('values snap to the grid from the minimum and stay inside the range', () => {
  expect(snapToStep(21.3, 0.5, 7, 30)).toBe(21.5);
  expect(snapToStep(21.2, 0.5, 7, 30)).toBe(21);
  expect(snapToStep(21.3, 1, 7.5, 30)).toBe(21.5);
  expect(snapToStep(5, 0.5, 7, 30)).toBe(7);
  expect(snapToStep(99, 0.5, 7, 30)).toBe(30);
  expect(snapToStep(99, 2, 7, 30)).toBe(29);
  expect(snapToStep(0.30000000000000004, 0.1, 0, 1)).toBe(0.3);
  expect(snapToStep(Number.NaN, 0.5, 7, 30)).toBe(7);
  expect(snapToStep(12, 0, 7, 30)).toBe(12);
  expect(snapToStep(12, -1, 7, 30)).toBe(12);
  expect(snapToStep(12, 1, 30, 7)).toBe(30);
});

test('a fraction maps to a snapped value and back', () => {
  expect(valueAtFraction(0, 10, 30, 0.5)).toBe(10);
  expect(valueAtFraction(1, 10, 30, 0.5)).toBe(30);
  expect(valueAtFraction(0.5, 10, 30, 0.5)).toBe(20);
  expect(valueAtFraction(-3, 10, 30, 0.5)).toBe(10);
  expect(valueAtFraction(7, 10, 30, 0.5)).toBe(30);
});

test('plus and minus move one step and stop at the ends', () => {
  expect(bumpValue(21, 1, 0.5, 7, 30)).toBe(21.5);
  expect(bumpValue(21, -1, 0.5, 7, 30)).toBe(20.5);
  expect(bumpValue(30, 1, 0.5, 7, 30)).toBe(30);
  expect(bumpValue(7, -1, 0.5, 7, 30)).toBe(7);
  expect(bumpValue(20, 1, 0, 7, 30)).toBe(21);
});

test('dial points start at the lower left, pass the top and end at the lower right', () => {
  const start = dialPoint(0);
  const top = dialPoint(0.5);
  const end = dialPoint(1);
  expect(top.x).toBeCloseTo(DIAL_CENTER, 1);
  expect(top.y).toBeCloseTo(DIAL_CENTER - DIAL_RADIUS, 1);
  expect(start.x).toBeLessThan(DIAL_CENTER);
  expect(start.y).toBeGreaterThan(DIAL_CENTER);
  expect(end.x).toBeGreaterThan(DIAL_CENTER);
  expect(end.x - DIAL_CENTER).toBeCloseTo(DIAL_CENTER - start.x, 1);
  expect(dialPoint(9)).toEqual(end);
});

test('arc paths: empty for no range, large arc flag past half the sweep', () => {
  expect(dialArcPath(0.5, 0.5)).toBe('');
  expect(dialArcPath(0.8, 0.2)).toBe('');
  expect(dialArcPath(0, 0.3)).toMatch(/ 0 0 1 /);
  expect(dialArcPath(0, 0.8)).toMatch(/ 0 1 1 /);
  expect(dialArcPath(-1, 2)).toBe(dialArcPath(0, 1));
});

test('the shape has one handle, two handles or none, and a marker only with a current value', () => {
  const single = dialShape({ min: 10, max: 30, target: 20, low: null, high: null, current: 15 });
  expect(single.handles.map((h) => h.which)).toEqual(['target']);
  expect(single.handles[0].fraction).toBe(0.5);
  expect(single.progress).not.toBe('');
  expect(single.marker).not.toBeNull();
  const dual = dialShape({ min: 10, max: 30, target: null, low: 18, high: 24, current: null });
  expect(dual.handles.map((h) => h.which)).toEqual(['low', 'high']);
  expect(dual.marker).toBeNull();
  const none = dialShape({ min: 10, max: 30, target: null, low: null, high: null, current: null });
  expect(none.handles).toEqual([]);
  expect(none.progress).toBe('');
  expect(none.track).not.toBe('');
});

test('the nearer handle is the one that moves', () => {
  expect(nearestHandle(0.2, 0.3, 0.7)).toBe('low');
  expect(nearestHandle(0.9, 0.3, 0.7)).toBe('high');
  expect(nearestHandle(0.5, 0.3, 0.7)).toBe('high');
  expect(nearestHandle(0.5, 0.5, 0.5)).toBe('low');
  expect(nearestHandle(0.6, 0.5, 0.5)).toBe('high');
});

test('moving one handle never crosses the other and leaves it alone', () => {
  expect(moveHandle('low', 25, 18, 24, 0.5, 7, 30)).toEqual({ low: 23.5, high: 24 });
  expect(moveHandle('high', 10, 18, 24, 0.5, 7, 30)).toEqual({ low: 18, high: 18.5 });
  expect(moveHandle('low', 20, 18, 24, 0.5, 7, 30)).toEqual({ low: 20, high: 24 });
  expect(moveHandle('high', 99, 18, 24, 0.5, 7, 30)).toEqual({ low: 18, high: 30 });
  expect(moveHandle('low', 1, 18, 24, 0.5, 7, 30)).toEqual({ low: 7, high: 24 });
  expect(moveHandle('low', 23.9, 18, 24, 1, 7, 30, 3)).toEqual({ low: 21, high: 24 });
});

test('a held button repeats slowly then faster', () => {
  expect(holdRepeatDelay(0)).toBeGreaterThan(holdRepeatDelay(1));
  expect(holdRepeatDelay(1)).toBeGreaterThan(holdRepeatDelay(5));
  expect(holdRepeatDelay(5)).toBeGreaterThan(holdRepeatDelay(12));
  expect(holdRepeatDelay(1e6)).toBe(holdRepeatDelay(12));
  expect(holdRepeatDelay(-4)).toBe(holdRepeatDelay(0));
});
