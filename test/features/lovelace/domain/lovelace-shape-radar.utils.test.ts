import { expect, test } from 'vitest';
import {
  axisAngle,
  axisFraction,
  axisScales,
  labelSpot,
  niceCeil,
  polygonPath,
  radarPoints,
  ringLevels,
  ringPath,
} from '@/features/lovelace/domain/lovelace-shape-radar.utils';

test('axisAngle spreads axes evenly from the start', () => {
  expect(axisAngle(0, 4)).toBe(0);
  expect(axisAngle(1, 4)).toBeCloseTo(Math.PI / 2);
  expect(axisAngle(2, 4, 1)).toBeCloseTo(1 + Math.PI);
  expect(axisAngle(0, 0)).toBe(0);
});

test('axisFraction clamps and reads missing as 0', () => {
  expect(axisFraction(50, 0, 100)).toBe(0.5);
  expect(axisFraction(150, 0, 100)).toBe(1);
  expect(axisFraction(-5, 0, 100)).toBe(0);
  expect(axisFraction(null, 0, 100)).toBe(0);
  expect(axisFraction(Number.NaN, 0, 100)).toBe(0);
  expect(axisFraction(5, 10, 10)).toBe(0);
  expect(axisFraction(5, 10, 0)).toBe(0);
});

test('niceCeil rounds up to round numbers', () => {
  expect([83, 2010, 1.3, 1, 0.07, 5000, 11].map(niceCeil)).toEqual([
    100, 2500, 1.5, 1, 0.08, 5000, 12,
  ]);
  expect(niceCeil(0)).toBe(1);
  expect(niceCeil(-4)).toBe(1);
  expect(niceCeil(Number.NaN)).toBe(1);
});

test('axisScales uses a common scale, own limits, and per axis scaling', () => {
  const axes = [{}, { max: 10 }, { min: -5 }];
  const series = [
    [40, 8, 20],
    [null, 9, 30],
  ];
  expect(axisScales(axes, series)).toEqual([
    { min: 0, max: 40 },
    { min: 0, max: 10 },
    { min: -5, max: 40 },
  ]);
  expect(axisScales(axes, series, { max: 100 })[0]).toEqual({ min: 0, max: 100 });
  expect(axisScales([{}, {}, {}], series, { perAxis: true })).toEqual([
    { min: 0, max: 40 },
    { min: 0, max: 10 },
    { min: 0, max: 30 },
  ]);
  expect(axisScales([{}, {}], [])).toEqual([
    { min: 0, max: 1 },
    { min: 0, max: 1 },
  ]);
  expect(axisScales([{ min: 5, max: 5 }], [[1]])[0]).toEqual({ min: 5, max: 6 });
  expect(axisScales([{}, {}], [[null, null]], { perAxis: true })[0].max).toBe(1);
});

test('radarPoints sits values at their fraction along each axis', () => {
  const p = radarPoints([100, 50, null, 100], Array(4).fill({ min: 0, max: 100 }), 0, 0, 100);
  expect(p[0].y).toBeCloseTo(-100);
  expect(p[1].x).toBeCloseTo(50);
  expect(p[2]).toMatchObject({ x: expect.closeTo(0, 6), y: expect.closeTo(0, 6) });
  expect(p[3].x).toBeCloseTo(-100);
});

test('polygonPath closes straight and smooth, and refuses fewer than 3 points', () => {
  const tri = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 5, y: 8 },
  ];
  expect(polygonPath(tri)).toBe('M0 0L10 0L5 8Z');
  expect(polygonPath(tri, true)).toMatch(/^M0 0C.*Z$/);
  expect(polygonPath(tri, true).match(/C/g)).toHaveLength(3);
  expect(polygonPath(tri.slice(0, 2))).toBe('');
  expect(polygonPath([])).toBe('');
});

test('ringPath makes a polygon or a circle and ringLevels counts up to 1', () => {
  expect(ringPath(1, 6, 0, 0, 100, 'polygon').match(/L/g)).toHaveLength(5);
  expect(ringPath(0.5, 5, 0, 0, 100, 'circle')).toMatch(/^M-50 0a50 50/);
  expect(ringLevels(4)).toEqual([0.25, 0.5, 0.75, 1]);
  expect(ringLevels(0)).toEqual([]);
  expect(ringLevels(99)).toHaveLength(10);
  expect(ringLevels(-1)).toEqual([]);
});

test('labelSpot hangs labels outside with the right anchor', () => {
  expect(labelSpot(0, 4, 0, 0, 100, 10).anchor).toBe('middle');
  expect(labelSpot(0, 4, 0, 0, 100, 10).y).toBeCloseTo(-110);
  expect(labelSpot(1, 4, 0, 0, 100, 10).anchor).toBe('start');
  expect(labelSpot(3, 4, 0, 0, 100, 10).anchor).toBe('end');
});
