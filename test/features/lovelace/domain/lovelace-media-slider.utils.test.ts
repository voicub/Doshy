import { expect, test } from 'vitest';
import {
  keyedFraction,
  shownValue,
  sliderFraction,
  snapFraction,
  throttleDecision,
} from '@/features/lovelace/domain/lovelace-media-slider.utils';

test('a pointer maps to a fraction of the track, clamped', () => {
  expect(sliderFraction(150, 100, 200)).toBe(0.25);
  expect(sliderFraction(50, 100, 200)).toBe(0);
  expect(sliderFraction(400, 100, 200)).toBe(1);
});

test('an inverted track is full at the start', () => {
  expect(sliderFraction(120, 100, 200, true)).toBeCloseTo(0.9, 6);
  expect(sliderFraction(0, 100, 200, true)).toBe(1);
});

test('a broken track gives 0', () => {
  expect(sliderFraction(10, 0, 0)).toBe(0);
  expect(sliderFraction(NaN, 0, 100)).toBe(0);
  expect(sliderFraction(10, 0, -4)).toBe(0);
});

test('fractions snap to a step of the range', () => {
  expect(snapFraction(0.4321, 100, 5)).toBe(0.45);
  expect(snapFraction(0.4321, 100, 0)).toBe(0.4321);
  expect(snapFraction(2, 100, 5)).toBe(1);
  expect(snapFraction(0.5, 0, 5)).toBe(0.5);
});

test('arrow keys move by the step and stop at the ends', () => {
  expect(keyedFraction(0.5, 1, 0.05)).toBe(0.55);
  expect(keyedFraction(0.98, 1, 0.05)).toBe(1);
  expect(keyedFraction(0.02, -1, 0.05)).toBe(0);
  expect(keyedFraction(0.1 + 0.2, 1, 0.1)).toBe(0.4);
});

test('the throttle lets the first call and one per interval through', () => {
  expect(throttleDecision(null, 1000, 150)).toEqual({ sendNow: true, waitMs: 0 });
  expect(throttleDecision(1000, 1100, 150)).toEqual({ sendNow: false, waitMs: 50 });
  expect(throttleDecision(1000, 1150, 150)).toEqual({ sendNow: true, waitMs: 0 });
  expect(throttleDecision(1000, 5000, 150).sendNow).toBe(true);
});

test('a clock that went backwards does not block the throttle', () => {
  expect(throttleDecision(5000, 1000, 150).sendNow).toBe(true);
});

test('a slider keeps what it sent until Home Assistant reports it or the hold is over', () => {
  const pending = { value: 0.8, at: 1000 };
  expect(shownValue(0.42, pending, 1500)).toBe(0.8);
  expect(shownValue(0.795, pending, 1500)).toBe(0.795);
  expect(shownValue(0.42, pending, 1000 + 2000)).toBe(0.42);
  expect(shownValue(null, pending, 1500)).toBe(0.8);
  expect(shownValue(0.42, undefined, 1500)).toBe(0.42);
  expect(shownValue(0.42, pending, 500)).toBe(0.42);
});
