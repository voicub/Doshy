import { expect, test } from 'vitest';
import {
  AUTO_REFERENCE_FLOOR_W,
  FLOW_STEPS,
  capParticles,
  flowFraction,
  flowLevel,
  lineWidth,
  particleCount,
  particleDelays,
  particleDiameter,
  referencePower,
  travelSeconds,
} from '@/features/lovelace/domain/lovelace-energy-flow-motion.utils';

test('reference power: configured wins, else the biggest reading with headroom, never under the floor', () => {
  expect(referencePower(8000, [100])).toBe(8000);
  expect(referencePower(undefined, [])).toBe(AUTO_REFERENCE_FLOOR_W);
  expect(referencePower(undefined, [500, -800])).toBe(AUTO_REFERENCE_FLOOR_W);
  expect(referencePower(undefined, [-9000, 100])).toBe(11250);
  expect(referencePower(0, [4000])).toBe(5000);
});

test('flowFraction is a clamped square root of the power over the reference', () => {
  expect(flowFraction(0, 4000)).toBe(0);
  expect(flowFraction(1000, 4000)).toBeCloseTo(0.5);
  expect(flowFraction(-1000, 4000)).toBeCloseTo(0.5);
  expect(flowFraction(50000, 4000)).toBe(1);
  expect(flowFraction(100, 0)).toBe(0);
});

test('flowLevel is 0 at idle, at least 1 above it and at most FLOW_STEPS', () => {
  expect(flowLevel(10, 4000, 10)).toBe(0);
  expect(flowLevel(-5, 4000, 10)).toBe(0);
  expect(flowLevel(11, 4000, 10)).toBe(1);
  expect(flowLevel(4000, 4000, 10)).toBe(FLOW_STEPS);
  expect(flowLevel(1e9, 4000, 10)).toBe(FLOW_STEPS);
  expect(flowLevel(-2000, 4000, 10)).toBe(flowLevel(2000, 4000, 10));
});

test('more power is a thicker line, a bigger dot, more dots and a faster trip', () => {
  expect(lineWidth(0)).toBe(1.5);
  expect(lineWidth(FLOW_STEPS)).toBeGreaterThan(lineWidth(1));
  expect(particleDiameter(FLOW_STEPS)).toBeGreaterThan(particleDiameter(1));
  expect(particleDiameter(3, 2)).toBeCloseTo(2 * particleDiameter(3, 1), 1);
  expect(particleCount(FLOW_STEPS, 300)).toBeGreaterThan(particleCount(1, 300));
  expect(travelSeconds(FLOW_STEPS, 300)).toBeLessThan(travelSeconds(1, 300));
});

test('particle counts: none when idle or no path, capped per flow, scaled by density', () => {
  expect(particleCount(0, 300)).toBe(0);
  expect(particleCount(4, 0)).toBe(0);
  expect(particleCount(FLOW_STEPS, 5000)).toBe(10);
  expect(particleCount(FLOW_STEPS, 5000, 1, 4)).toBe(4);
  expect(particleCount(1, 10)).toBe(1);
  expect(particleCount(4, 300, 2)).toBeGreaterThanOrEqual(particleCount(4, 300, 1));
});

test('travel time is bounded and follows the speed setting', () => {
  expect(travelSeconds(1, 1)).toBe(0.6);
  expect(travelSeconds(1, 1e6)).toBe(24);
  expect(travelSeconds(4, 300, 2)).toBeLessThan(travelSeconds(4, 300, 1));
  expect(travelSeconds(4, 300, 0)).toBeGreaterThan(0);
});

test('capParticles keeps the total within the cap, every flow keeps one first, busiest lose first', () => {
  expect(capParticles([5, 5, 5], 100)).toEqual([5, 5, 5]);
  const cut = capParticles([10, 2, 1], 8);
  expect(cut.reduce((a, b) => a + b, 0)).toBe(8);
  expect(cut[1]).toBeGreaterThanOrEqual(1);
  expect(cut[2]).toBe(1);
  expect(capParticles([4, 4], 0)).toEqual([0, 0]);
  const tight = capParticles([3, 3, 3, 3], 2);
  expect(tight.reduce((a, b) => a + b, 0)).toBe(2);
  expect(capParticles([], 10)).toEqual([]);
  expect(capParticles([0, 0], 5)).toEqual([0, 0]);
});

test('delays spread the dots evenly over one trip, negative so the flow is full at once', () => {
  expect(particleDelays(0, 4)).toEqual([]);
  expect(particleDelays(1, 4)).toEqual([0]);
  expect(particleDelays(4, 4)).toEqual([0, -1, -2, -3]);
});
