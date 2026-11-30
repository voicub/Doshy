import { expect, test } from 'vitest';
import {
  orbitLayout,
  orbitMix,
  orbitSeconds,
} from '@/features/lovelace/domain/lovelace-energy-flow-orbit.utils';

const full = { hasSolar: true, hasGrid: true, hasBattery: true };

test('orbit: home in the middle, solar on top, grid left and battery right on the upper half', () => {
  const l = orbitLayout({ width: 400, ...full, consumers: 3 });
  expect(l.center).toEqual({ x: 200, y: l.height / 2 });
  expect(l.solar.y).toBeLessThan(l.center.y);
  expect(l.solar.x).toBeCloseTo(l.center.x);
  expect(l.grid.x).toBeLessThan(l.center.x);
  expect(l.battery.x).toBeGreaterThan(l.center.x);
  expect(l.grid.y).toBeLessThan(l.center.y);
  expect(l.consumers).toHaveLength(3);
  expect(l.consumers.every((c) => c.y > l.center.y)).toBe(true);
});

test('orbit: every node sits on the ring (or the inner ring) and inside the card', () => {
  const l = orbitLayout({ width: 400, ...full, consumers: 11 });
  for (const p of [l.solar, l.grid, l.battery, ...l.consumers]) {
    const d = Math.hypot(p.x - l.center.x, p.y - l.center.y);
    expect(d).toBeLessThanOrEqual(l.ring + 0.01);
    expect(d).toBeGreaterThan(l.ring * 0.7);
    expect(p.x - l.r).toBeGreaterThanOrEqual(-1);
    expect(p.x + l.r).toBeLessThanOrEqual(l.width + 1);
  }
});

test('orbit: many consumers shrink the discs but never below the minimum', () => {
  const few = orbitLayout({ width: 400, ...full, consumers: 2 });
  const many = orbitLayout({ width: 400, ...full, consumers: 11 });
  expect(many.r).toBeLessThan(few.r);
  expect(many.r).toBeGreaterThanOrEqual(16);
  expect(orbitLayout({ width: 400, ...full, consumers: 40 }).r).toBeGreaterThanOrEqual(16);
});

test('orbit: one consumer sits at the bottom, size is capped on wide cards, small widths are raised', () => {
  const one = orbitLayout({ width: 400, ...full, consumers: 1 });
  expect(one.consumers[0].x).toBeCloseTo(one.center.x);
  expect(one.consumers[0].y).toBeGreaterThan(one.center.y);
  const wide = orbitLayout({ width: 4000, ...full, consumers: 0 });
  expect(wide.height).toBe(560);
  expect(wide.center.x).toBe(2000);
  expect(orbitLayout({ width: 5, ...full, consumers: 0 }).width).toBe(220);
});

test('orbit: a taller card stretches by a bounded factor', () => {
  expect(orbitLayout({ width: 400, ...full, consumers: 0, minHeight: 9999 }).height).toBeCloseTo(
    400 * 1.3,
  );
});

test('orbit mix: dots follow the shares, zero shares get none, the count is exact', () => {
  expect(
    orbitMix(
      [
        { key: 'solar', w: 750 },
        { key: 'grid', w: 250 },
      ],
      4,
    ),
  ).toEqual(['solar', 'solar', 'solar', 'grid']);
  expect(
    orbitMix(
      [
        { key: 'solar', w: 0 },
        { key: 'grid', w: 100 },
      ],
      3,
    ),
  ).toEqual(['grid', 'grid', 'grid']);
  expect(orbitMix([], 5)).toEqual([]);
  expect(orbitMix([{ key: 'a', w: 0 }], 5)).toEqual([]);
  expect(orbitMix([{ key: 'a', w: 1 }], 0)).toEqual([]);
  expect(
    orbitMix(
      [
        { key: 'a', w: 1 },
        { key: 'b', w: 1 },
        { key: 'c', w: 1 },
      ],
      7,
    ),
  ).toHaveLength(7);
});

test('orbit speed: busier is faster, bounded, follows the speed setting', () => {
  expect(orbitSeconds(1, 8)).toBe(36);
  expect(orbitSeconds(8, 8)).toBe(9);
  expect(orbitSeconds(8, 8, 2)).toBe(4.5);
  expect(orbitSeconds(4, 8)).toBeGreaterThan(orbitSeconds(6, 8));
  expect(orbitSeconds(1, 1)).toBe(36);
});
