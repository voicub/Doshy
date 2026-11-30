import { expect, test } from 'vitest';
import {
  clampRange,
  dragRange,
  isFull,
  keyStep,
  minSpanOf,
  panRange,
  pinchRange,
  zoomAround,
} from '@/features/lovelace/domain/lovelace-chart-zoom.utils';

const bounds = { from: 0, to: 1000 };
const min = 10;

test('minSpanOf is a hundredth, at least a minute, never more than the window', () => {
  expect(minSpanOf({ from: 0, to: 86_400_000 })).toBe(864_000);
  expect(minSpanOf({ from: 0, to: 3_600_000 })).toBe(60_000);
  expect(minSpanOf({ from: 0, to: 30_000 })).toBe(30_000);
});

test('clampRange keeps the span and slides inside the bounds', () => {
  expect(clampRange({ from: -50, to: 50 }, bounds, min)).toEqual({ from: 0, to: 100 });
  expect(clampRange({ from: 950, to: 1050 }, bounds, min)).toEqual({ from: 900, to: 1000 });
  expect(clampRange({ from: 100, to: 200 }, bounds, min)).toEqual({ from: 100, to: 200 });
});

test('clampRange never goes narrower than the minimum or wider than the bounds', () => {
  const narrow = clampRange({ from: 100, to: 101 }, bounds, min);
  expect(narrow.to - narrow.from).toBe(min);
  expect(narrow.from + narrow.to).toBeCloseTo(201);
  expect(clampRange({ from: -500, to: 5000 }, bounds, min)).toEqual(bounds);
});

test('zoomAround keeps the anchor where it is on screen', () => {
  const r = zoomAround({ from: 0, to: 1000 }, bounds, 250, 0.5, min);
  expect(r).toEqual({ from: 125, to: 625 });
  const frac = (250 - r.from) / (r.to - r.from);
  expect(frac).toBeCloseTo(0.25);
});

test('zoomAround out is capped by the bounds, in by the minimum span', () => {
  expect(zoomAround({ from: 400, to: 600 }, bounds, 500, 100, min)).toEqual(bounds);
  const tiny = zoomAround({ from: 400, to: 600 }, bounds, 500, 0.0001, min);
  expect(tiny.to - tiny.from).toBe(min);
  const edge = zoomAround({ from: 0, to: 1000 }, bounds, 0, 0.5, min);
  expect(edge).toEqual({ from: 0, to: 500 });
});

test('panRange stops at the bounds', () => {
  expect(panRange({ from: 100, to: 300 }, bounds, 50)).toEqual({ from: 150, to: 350 });
  expect(panRange({ from: 100, to: 300 }, bounds, -500)).toEqual({ from: 0, to: 200 });
  expect(panRange({ from: 100, to: 300 }, bounds, 5000)).toEqual({ from: 800, to: 1000 });
});

test('dragRange picks the range between two times in either order, null for a click', () => {
  expect(dragRange(300, 200, bounds, min)).toEqual({ from: 200, to: 300 });
  expect(dragRange(200, 300, bounds, min)).toEqual({ from: 200, to: 300 });
  expect(dragRange(200, 205, bounds, min)).toBeNull();
  expect(dragRange(-100, 2000, bounds, min)).toEqual(bounds);
});

test('pinchRange keeps both times under the fingers', () => {
  const plot = { x: 40, w: 300 };
  // times 400 and 600 under x 140 and 240 (100 px apart): 2 ms per px
  const r = pinchRange(400, 600, 140, 240, plot, bounds, min);
  expect(r).not.toBeNull();
  expect(r!.from).toBeCloseTo(400 - (140 - 40) * 2);
  expect(r!.to - r!.from).toBeCloseTo(300 * 2);
  // fingers move apart to 200 px: 1 ms per px, so the range halves
  const zoomed = pinchRange(400, 600, 90, 290, plot, bounds, min)!;
  expect(zoomed.to - zoomed.from).toBeCloseTo(300);
  expect(zoomed.from).toBeCloseTo(400 - (90 - 40));
});

test('pinchRange ignores fingers that are together or at the same time', () => {
  const plot = { x: 0, w: 300 };
  expect(pinchRange(400, 600, 100, 103, plot, bounds, min)).toBeNull();
  expect(pinchRange(400, 400, 100, 200, plot, bounds, min)).toBeNull();
});

test('pinchRange is clamped to the bounds', () => {
  const plot = { x: 0, w: 300 };
  const r = pinchRange(100, 200, 0, 30, plot, bounds, min)!;
  expect(r.from).toBeGreaterThanOrEqual(0);
  expect(r.to).toBeLessThanOrEqual(1000);
});

test('isFull and keyStep', () => {
  expect(isFull({ from: 0, to: 1000 }, bounds)).toBe(true);
  expect(isFull({ from: 0.5, to: 999.5 }, bounds)).toBe(true);
  expect(isFull({ from: 10, to: 1000 }, bounds)).toBe(false);
  expect(keyStep({ from: 100, to: 600 })).toBe(100);
});
