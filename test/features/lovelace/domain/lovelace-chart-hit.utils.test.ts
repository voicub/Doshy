import { expect, test } from 'vitest';
import {
  nearestPoint,
  rowsAt,
  snapTime,
  tipLeft,
  type HitSeries,
} from '@/features/lovelace/domain/lovelace-chart-hit.utils';

const pt = (t: number, v: number, y = 100 - v) => ({ t, v, y });
const a: HitSeries = { key: 'a', pts: [pt(0, 1), pt(10, 2), pt(20, 3), pt(30, 4)], tol: 6 };
const b: HitSeries = { key: 'b', pts: [pt(3, 10), pt(23, 30)], tol: 5 };

test('nearestPoint finds the closest time', () => {
  expect(nearestPoint(a.pts, 12)).toBe(1);
  expect(nearestPoint(a.pts, 16)).toBe(2);
  expect(nearestPoint(a.pts, -100)).toBe(0);
  expect(nearestPoint(a.pts, 999)).toBe(3);
  expect(nearestPoint([], 5)).toBe(-1);
  expect(nearestPoint([pt(7, 1)], 100)).toBe(0);
  expect(nearestPoint(a.pts, 15)).toBe(1);
});

test('snapTime is the time of the nearest point of any series', () => {
  expect(snapTime([a, b], 4)).toBe(3);
  expect(snapTime([a, b], 9)).toBe(10);
  expect(snapTime([a, b], 22)).toBe(23);
  expect(snapTime([], 5)).toBeNull();
  expect(snapTime([{ key: 'x', pts: [], tol: 1 }], 5)).toBeNull();
});

test('rowsAt returns each series point within its tolerance', () => {
  expect(rowsAt([a, b], 10).map((r) => r.key)).toEqual(['a']);
  expect(rowsAt([a, b], 3).map((r) => [r.key, r.t, r.v])).toEqual([
    ['a', 0, 1],
    ['b', 3, 10],
  ]);
  expect(rowsAt([a, b], 23).map((r) => r.key)).toEqual(['a', 'b']);
  expect(rowsAt([a], 1000)).toEqual([]);
  expect(rowsAt([], 5)).toEqual([]);
});

test('rowsAt carries the pixel y of the drawn point', () => {
  expect(rowsAt([a], 20)[0]).toEqual({ key: 'a', t: 20, v: 3, y: 97 });
});

test('tipLeft puts the tooltip right of the pointer, or left when it would not fit', () => {
  expect(tipLeft(50, 100, 400)).toBe(64);
  expect(tipLeft(350, 100, 400)).toBe(236);
  expect(tipLeft(10, 500, 400)).toBe(0);
});
