import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  afterDrag,
  orderDetents,
  startDetent,
  stepDetent,
  tapGrows,
  type SheetState,
} from '@/core/utils/sheet.utils';

const THREE: SheetState[] = ['peek', 'half', 'full'];

test('a tap on the handle toggles peek and full', () => {
  assert.equal(afterDrag('peek', 2), 'full');
  assert.equal(afterDrag('full', -3), 'peek');
});

test('a swipe up opens fully, a swipe down shrinks, a long swipe down closes a peeking sheet', () => {
  assert.equal(afterDrag('peek', -60), 'full');
  assert.equal(afterDrag('full', 60), 'peek');
  assert.equal(afterDrag('peek', 120), 'close');
  assert.equal(afterDrag('full', 120), 'peek');
});

test('a short drag changes nothing', () => {
  assert.equal(afterDrag('peek', 20), 'peek');
  assert.equal(afterDrag('full', -20), 'full');
});

test('with three detents a tap cycles up and wraps from the top', () => {
  assert.equal(afterDrag('peek', 0, THREE), 'half');
  assert.equal(afterDrag('half', 0, THREE), 'full');
  assert.equal(afterDrag('full', 0, THREE), 'peek');
});

test('with three detents a swipe goes one detent, and only the lowest closes', () => {
  assert.equal(afterDrag('peek', -60, THREE), 'half');
  assert.equal(afterDrag('half', -60, THREE), 'full');
  assert.equal(afterDrag('full', -60, THREE), 'full');
  assert.equal(afterDrag('full', 60, THREE), 'half');
  assert.equal(afterDrag('half', 120, THREE), 'peek');
  assert.equal(afterDrag('peek', 120, THREE), 'close');
  assert.equal(afterDrag('peek', 60, THREE), 'peek');
});

test('a sheet without peek closes from its lowest detent', () => {
  const upper: SheetState[] = ['half', 'full'];
  assert.equal(afterDrag('half', 120, upper), 'close');
  assert.equal(afterDrag('full', 60, upper), 'half');
});

test('detents are ordered lowest first, deduplicated, and default to peek and full', () => {
  assert.deepEqual(orderDetents(['full', 'peek', 'half', 'peek']), THREE);
  assert.deepEqual(orderDetents([]), ['peek', 'full']);
  assert.deepEqual(orderDetents(undefined), ['peek', 'full']);
});

test('a sheet opens at its initial detent when it has it, else at its lowest', () => {
  assert.equal(startDetent(THREE, 'half'), 'half');
  assert.equal(startDetent(['peek', 'full'], 'half'), 'peek');
  assert.equal(startDetent(['half', 'full']), 'half');
});

test('stepping stays inside the list, and a stranger counts as the lowest', () => {
  assert.equal(stepDetent('full', 1, THREE), 'full');
  assert.equal(stepDetent('peek', -1, THREE), 'peek');
  assert.equal(stepDetent('peek', 1, ['half', 'full']), 'full');
});

test('the handle says whether the next tap grows or shrinks the sheet', () => {
  assert.equal(tapGrows('peek'), true);
  assert.equal(tapGrows('full'), false);
  assert.equal(tapGrows('half', THREE), true);
  assert.equal(tapGrows('full', THREE), false);
});
