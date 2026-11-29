import assert from 'node:assert/strict';
import { test } from 'vitest';
import { FIT_MIN, fitScale } from '@/features/mobile/domain/mobile-statwall.utils';

test('short readings keep full size', () => {
  assert.equal(fitScale('21.5'), 1);
  assert.equal(fitScale(''), 1);
  assert.equal(fitScale('  12345  '), 1);
});

test('longer readings shrink in proportion', () => {
  assert.equal(fitScale('1234567890'), 0.5);
});

test('very long readings stop shrinking at the floor', () => {
  assert.equal(fitScale('x'.repeat(40)), FIT_MIN);
});
