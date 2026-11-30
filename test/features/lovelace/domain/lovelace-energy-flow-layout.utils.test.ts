import { expect, test } from 'vitest';
import {
  curveBetween,
  diagramLayout,
  elbowBetween,
  nodeRadius,
} from '@/features/lovelace/domain/lovelace-energy-flow-layout.utils';

const full = { hasSolar: true, hasGrid: true, hasBattery: true };

test('node radius grows with the width inside its bounds', () => {
  expect(nodeRadius(100)).toBe(27);
  expect(nodeRadius(5000)).toBe(46);
  expect(nodeRadius(300)).toBeCloseTo(40);
});

test('diagram: solar on top, grid left, home middle, battery right, consumers below', () => {
  const l = diagramLayout({ width: 390, ...full, consumers: 3 });
  expect(l.solar.y).toBeLessThan(l.home.y);
  expect(l.solar.x).toBeCloseTo(l.home.x);
  expect(l.grid.x).toBeLessThan(l.home.x);
  expect(l.battery.x).toBeGreaterThan(l.home.x);
  expect(l.grid.y).toBe(l.home.y);
  expect(l.consumers).toHaveLength(3);
  expect(l.consumers.every((c) => c.y > l.home.y)).toBe(true);
  expect(l.consumerRows).toEqual([0, 0, 0]);
  expect(l.height).toBeGreaterThan(l.consumers[0].y);
});

test('diagram: no solar moves the home up, no consumers makes it shorter', () => {
  const a = diagramLayout({ width: 390, ...full, consumers: 0 });
  const b = diagramLayout({ width: 390, ...full, hasSolar: false, consumers: 0 });
  expect(b.home.y).toBeLessThan(a.home.y);
  expect(b.height).toBeLessThan(a.height);
  expect(a.consumers).toEqual([]);
});

test('diagram: many consumers wrap into rows, smaller discs, nothing leaves the stage', () => {
  const l = diagramLayout({ width: 390, ...full, consumers: 11 });
  expect(Math.max(...l.consumerRows)).toBeGreaterThan(0);
  expect(l.cr).toBeLessThan(l.r);
  for (const c of l.consumers) {
    expect(c.x - l.cr).toBeGreaterThanOrEqual(0);
    expect(c.x + l.cr).toBeLessThanOrEqual(l.width);
  }
  const rowsY = [...new Set(l.consumers.map((c) => c.y))];
  expect(rowsY.length).toBe(Math.max(...l.consumerRows) + 1);
});

test('diagram: a wide card keeps the stage at its maximum width, centred', () => {
  const l = diagramLayout({ width: 3000, ...full, consumers: 2 });
  expect(l.home.x).toBeCloseTo(1500);
  expect(l.battery.x - l.grid.x).toBeLessThan(900);
});

test('diagram: a tiny width is raised to a usable one; a taller card stretches by a bounded factor', () => {
  expect(diagramLayout({ width: 10, ...full, consumers: 0 }).width).toBe(200);
  const natural = diagramLayout({ width: 390, ...full, consumers: 0 }).height;
  const stretched = diagramLayout({
    width: 390,
    ...full,
    consumers: 0,
    minHeight: natural * 5,
  }).height;
  expect(stretched).toBeCloseTo(natural * 1.4);
  expect(diagramLayout({ width: 390, ...full, consumers: 0, minHeight: 10 }).height).toBe(natural);
});

test('curve: starts and ends at the discs, has a length and a middle on the way', () => {
  const c = curveBetween({ x: 0, y: 0 }, { x: 200, y: 0 }, 30, 30, 0);
  expect(c.at(0).x).toBeCloseTo(33);
  expect(c.at(1).x).toBeCloseTo(167);
  expect(c.length).toBeCloseTo(134, 0);
  expect(c.mid.x).toBeCloseTo(100);
  expect(c.angle).toBeCloseTo(0);
  expect(c.d.startsWith('M33 0C')).toBe(true);
});

test('curve: a positive bend bows to the right hand of the direction of travel on screen (down when going right), a negative one the other way', () => {
  const down = curveBetween({ x: 0, y: 0 }, { x: 200, y: 0 }, 20, 20, 0.4);
  const up = curveBetween({ x: 0, y: 0 }, { x: 200, y: 0 }, 20, 20, -0.4);
  expect(down.mid.y).toBeGreaterThan(0);
  expect(up.mid.y).toBeLessThan(0);
  expect(down.length).toBeGreaterThan(160);
  expect(down.mid.y).toBeCloseTo(-up.mid.y);
});

test('curve: a vertical line points down, same nodes give a finite curve', () => {
  const c = curveBetween({ x: 50, y: 0 }, { x: 50, y: 100 }, 20, 20, 0);
  expect(c.angle).toBeCloseTo(Math.PI / 2);
  const same = curveBetween({ x: 5, y: 5 }, { x: 5, y: 5 }, 10, 10, 0.3);
  expect(Number.isFinite(same.length)).toBe(true);
  expect(same.d).not.toContain('NaN');
});

test('elbow: rounded corners, the length of the straight legs, a point at any fraction', () => {
  const e = elbowBetween(
    [
      { x: 0, y: 0 },
      { x: 0, y: 10 },
      { x: 20, y: 10 },
      { x: 20, y: 30 },
    ],
    4,
  );
  expect(e.length).toBe(50);
  expect(e.at(0)).toEqual({ x: 0, y: 0 });
  expect(e.at(1)).toEqual({ x: 20, y: 30 });
  expect(e.at(0.5).y).toBe(10);
  expect(e.d).toContain('Q');
  expect(
    elbowBetween([
      { x: 0, y: 0 },
      { x: 0, y: 40 },
    ]).d,
  ).toBe('M0 0L0 40');
  expect(
    elbowBetween([
      { x: 0, y: 0 },
      { x: 0, y: 40 },
    ]).angle,
  ).toBeCloseTo(Math.PI / 2);
});
