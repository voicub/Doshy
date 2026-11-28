import assert from 'node:assert/strict';
import { test } from 'vitest';
import { placeTip } from '@/core/utils/tip-placement.utils';

const screen = { width: 1000, height: 700 };
const tip = { width: 100, height: 24 };

test('a label sits centred above its button', () => {
  const p = placeTip({ left: 480, top: 650, width: 40, height: 40 }, tip, screen);
  assert.deepEqual(p, { left: 450, top: 650 - 10 - 24 });
});

test('a label never leaves the screen sideways', () => {
  assert.equal(placeTip({ left: 0, top: 650, width: 30, height: 30 }, tip, screen).left, 8);
  assert.equal(
    placeTip({ left: 975, top: 650, width: 25, height: 30 }, tip, screen).left,
    1000 - 8 - 100,
  );
});

test('a label flips below a button at the top of the screen', () => {
  const p = placeTip({ left: 480, top: 5, width: 40, height: 30 }, tip, screen);
  assert.equal(p.top, 5 + 30 + 10);
});

test('a label below a button at the bottom edge still fits on the screen', () => {
  const p = placeTip({ left: 480, top: 5, width: 40, height: 690 }, tip, screen);
  assert.equal(p.top, 700 - 8 - 24);
});
