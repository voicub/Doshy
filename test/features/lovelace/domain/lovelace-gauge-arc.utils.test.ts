import { expect, test } from 'vitest';
import {
  angleAt,
  arcPath,
  ARC_SHAPES,
  dashOffset,
  fractionOf,
  gaugeTicks,
  needlePath,
  polar,
  ringRadii,
  tickSegment,
} from '@/features/lovelace/domain/lovelace-gauge-arc.utils';

test('fractionOf clamps and survives bad input', () => {
  expect(fractionOf(50, 0, 100)).toBe(0.5);
  expect(fractionOf(-5, 0, 100)).toBe(0);
  expect(fractionOf(500, 0, 100)).toBe(1);
  expect(fractionOf(NaN, 0, 100)).toBe(0);
  expect(fractionOf(5, 5, 5)).toBe(1);
  expect(fractionOf(4, 5, 5)).toBe(0);
});

test('polar puts 0 degrees at the top and 90 at the right', () => {
  expect(polar(100, 100, 50, 0)).toEqual({ x: 100, y: 50 });
  expect(polar(100, 100, 50, 90)).toEqual({ x: 150, y: 100 });
  expect(polar(100, 100, 50, 180)).toEqual({ x: 100, y: 150 });
});

test('arcPath sets the large arc flag and handles empty and full arcs', () => {
  expect(arcPath(100, 100, 50, 0, 90)).toBe('M100 50A50 50 0 0 1 150 100');
  expect(arcPath(100, 100, 50, -135, 135)).toContain('0 1 1');
  expect(arcPath(100, 100, 50, 10, 10)).toBe('');
  expect(arcPath(100, 100, 0, 0, 90)).toBe('');
  expect(arcPath(100, 100, 50, 0, NaN)).toBe('');
  expect(arcPath(100, 100, 50, 0, 360).match(/A/g)).toHaveLength(2);
  expect(arcPath(100, 100, 50, 90, 0)).toContain('0 0 0');
});

test('angleAt maps fractions onto a shape', () => {
  expect(angleAt(0, ARC_SHAPES.radial)).toBe(-135);
  expect(angleAt(1, ARC_SHAPES.radial)).toBe(135);
  expect(angleAt(0.5, ARC_SHAPES.speedometer)).toBe(0);
  expect(angleAt(9, ARC_SHAPES.half)).toBe(90);
  expect(angleAt(-1, ARC_SHAPES.half)).toBe(-90);
});

test('gaugeTicks gives round majors with minors between', () => {
  const t = gaugeTicks(0, 100, 5, 4);
  expect(t.filter((x) => x.major).map((x) => x.value)).toEqual([0, 20, 40, 60, 80, 100]);
  expect(t).toHaveLength(26);
  expect(t[0].fraction).toBe(0);
  expect(t[t.length - 1].fraction).toBe(1);
  expect(gaugeTicks(0, 100, 5, 0).every((x) => x.major)).toBe(true);
});

test('gaugeTicks handles ranges that do not start on a round number and empty ranges', () => {
  const t = gaugeTicks(3, 47, 4, 1);
  expect(t.every((x) => x.value >= 3 && x.value <= 47)).toBe(true);
  expect(gaugeTicks(5, 5)).toEqual([]);
  expect(gaugeTicks(10, 0)).toEqual([]);
  expect(gaugeTicks(NaN, 1)).toEqual([]);
  expect(gaugeTicks(0, 1, 999, 99).length).toBeLessThan(400);
});

test('tickSegment runs inwards from the radius', () => {
  expect(tickSegment(100, 100, 80, 10, 0)).toEqual({ x1: 100, y1: 20, x2: 100, y2: 30 });
});

test('needlePath is a tapered blade pointing up', () => {
  expect(needlePath(100, 100, 60, 8, 10)).toBe('M96 110L100 40L104 110Z');
  expect(needlePath(100, 100, 0, 0)).toContain('L100 99');
});

test('ringRadii steps inwards and stops before the centre', () => {
  expect(ringRadii(3, 90, 12, 4)).toEqual([90, 74, 58]);
  expect(ringRadii(4, 20, 12, 4)).toEqual([20]);
  expect(ringRadii(0, 90, 12, 4)).toEqual([]);
});

test('dashOffset shows a fraction of a pathLength 100 path', () => {
  expect(dashOffset(0.25)).toBe(75);
  expect(dashOffset(2)).toBe(0);
  expect(dashOffset(-1)).toBe(100);
});
