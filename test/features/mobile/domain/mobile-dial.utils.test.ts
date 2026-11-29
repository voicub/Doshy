import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  DIAL_ARC,
  dialAngle,
  dialFraction,
  dialFractionAt,
  dialOffset,
} from '@/features/mobile/domain/mobile-dial.utils';

test('the fraction is where the value sits in the range, clamped', () => {
  assert.equal(dialFraction(21, 7, 35), 0.5);
  assert.equal(dialFraction(5, 7, 35), 0);
  assert.equal(dialFraction(40, 7, 35), 1);
});

test('a broken range or value draws an empty dial, not NaN', () => {
  assert.equal(dialFraction(NaN, 7, 35), 0);
  assert.equal(dialFraction(20, 35, 7), 0);
  assert.equal(dialFraction(20, 20, 20), 0);
  assert.equal(dialFraction(Infinity, 7, 35), 0);
});

test('a full dial leaves no gap in the dash and an empty one hides all of it', () => {
  assert.equal(dialOffset(1), 0);
  assert.equal(dialOffset(0), DIAL_ARC);
  assert.equal(dialOffset(0.5), DIAL_ARC / 2);
});

test('the marker runs from the lower left over the top to the lower right', () => {
  assert.equal(dialAngle(0), 135);
  assert.equal(dialAngle(0.5), 270);
  assert.equal(dialAngle(1), 405);
});

test('a pointer on the dial reads as a fraction of the arc', () => {
  assert.equal(dialFractionAt(0, 0, -10, 10), 0); // lower left end
  assert.ok(Math.abs(dialFractionAt(0, 0, 0, -10) - 0.5) < 1e-9); // straight up
  assert.ok(Math.abs(dialFractionAt(0, 0, 10, 10) - 1) < 1e-9); // lower right end
  assert.ok(Math.abs(dialFractionAt(0, 0, -10, 0) - 1 / 6) < 1e-9); // 9 o'clock
});

test('the gap at the bottom snaps to the nearer end', () => {
  assert.equal(dialFractionAt(0, 0, -2, 10), 0);
  assert.equal(dialFractionAt(0, 0, 2, 10), 1);
});
