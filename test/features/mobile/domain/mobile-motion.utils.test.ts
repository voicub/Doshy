import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  decimalsOf,
  motionLevel,
  STAGGER_CAP,
  staggerMs,
  tweenAt,
  tweenMs,
  TIER_MOTION,
} from '@/features/mobile/domain/mobile-motion.utils';
import { TIER_ORDER } from '@/core/lib/quality.store';

test('reduced motion always wins', () => {
  for (const tier of TIER_ORDER) assert.equal(motionLevel('full', tier, true), 'off');
});

test('the Raspberry Pi tiers never animate, whatever the dashboard asks', () => {
  assert.equal(motionLevel('full', 'eco', false), 'off');
  assert.equal(motionLevel('full', 'low', false), 'off');
});

test('the dashboard ceiling lowers a strong device but never raises a weak one', () => {
  assert.equal(motionLevel('calm', 'ultra', false), 'calm');
  assert.equal(motionLevel('off', 'high', false), 'off');
  assert.equal(motionLevel('full', 'medium', false), TIER_MOTION.medium);
  assert.equal(motionLevel('full', 'ultra', false), 'full');
});

test('a damaged ceiling counts as full, still capped by the tier', () => {
  assert.equal(motionLevel('loud' as never, 'ultra', false), 'full');
  assert.equal(motionLevel('loud' as never, 'eco', false), 'off');
});

test('the entrance delay grows per card and stops growing', () => {
  assert.equal(staggerMs(0), 0);
  assert.ok(staggerMs(3) > staggerMs(2));
  assert.equal(staggerMs(STAGGER_CAP + 20), staggerMs(STAGGER_CAP - 1));
  assert.equal(staggerMs(-4), 0);
});

test('a count-up starts at the old value, ends at the new one and never overshoots', () => {
  assert.equal(tweenAt(10, 20, 0, 500), 10);
  assert.equal(tweenAt(10, 20, 500, 500), 20);
  assert.equal(tweenAt(10, 20, 900, 500), 20);
  const mid = tweenAt(10, 20, 250, 500);
  assert.ok(mid > 10 && mid < 20);
  assert.equal(tweenAt(10, 20, 100, 0), 20);
  const down = tweenAt(20, 10, 250, 500);
  assert.ok(down > 10 && down < 20);
});

test('a count-up lasts longer for a bigger jump but stays within bounds', () => {
  assert.ok(tweenMs(0, 1000) > tweenMs(999, 1000));
  assert.ok(tweenMs(0, 0) >= 300);
  assert.ok(tweenMs(0, 1e9) <= 900);
});

test('decimals follow the number as written', () => {
  assert.equal(decimalsOf(21.5), 1);
  assert.equal(decimalsOf(100), 0);
  assert.equal(decimalsOf(0.125), 3);
  assert.equal(decimalsOf(NaN), 0);
});
