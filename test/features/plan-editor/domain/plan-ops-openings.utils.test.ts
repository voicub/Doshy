import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  hingeForHand,
  hingeHand,
  openingEnd,
  openingStart,
  tFromEnd,
  tFromStart,
} from '@/features/plan-editor/domain/plan-ops-openings.utils';
import {} from '@test/features/plan-editor/domain/plan-ops.fixture';

test('opening offsets from each end round-trip', () => {
  const o = { t: 0.4, width: 1 };
  assert.ok(Math.abs(openingStart(o, 5) - 1.5) < 1e-9);
  assert.ok(Math.abs(openingEnd(o, 5) - 2.5) < 1e-9);
  assert.ok(Math.abs(tFromStart(1.5, 1, 5) - 0.4) < 1e-9);
  assert.ok(Math.abs(tFromEnd(2.5, 1, 5) - 0.4) < 1e-9);
});

test('hinge hand is read standing on the swing side facing the door', () => {
  // west-to-east wall, swing left = north side: you stand north facing south, the west (start) end is on your right
  assert.equal(hingeHand({ hinge: 'start', swing: 'left' }), 'right');
  assert.equal(hingeHand({}), 'right'); // defaults
  assert.equal(hingeHand({ hinge: 'end', swing: 'left' }), 'left');
  // swing right = south side: you face north, the west (start) end is on your left
  assert.equal(hingeHand({ hinge: 'start', swing: 'right' }), 'left');
  assert.equal(hingeHand({ hinge: 'end', swing: 'right' }), 'right');
  for (const hinge of ['start', 'end'] as const)
    for (const swing of ['left', 'right'] as const)
      assert.equal(hingeForHand(hingeHand({ hinge, swing }), swing), hinge);
});

test('hingeForHand covers all four hand and swing pairs', () => {
  assert.equal(hingeForHand('right', 'left'), 'start');
  assert.equal(hingeForHand('left', 'left'), 'end');
  assert.equal(hingeForHand('right', 'right'), 'end');
  assert.equal(hingeForHand('left', 'right'), 'start');
});

test('the two edge distances and the opening width add up to the wall length', () => {
  for (const t of [0.1, 0.5, 0.9]) {
    const o = { t, width: 0.8 };
    assert.ok(Math.abs(openingStart(o, 4) + openingEnd(o, 4) + o.width - 4) < 1e-9);
  }
  assert.ok(Math.abs(openingStart({ t: 0.5, width: 1 }, 4) - 1.5) < 1e-9);
});
