import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  badgeOf,
  cycleEnded,
  glanceOf,
  readyAbout,
  remainingWords,
  washColor,
  WASH_COLOR,
} from '@/features/appliances/domain/wash-words.utils';
import type { WashState } from '@/features/appliances/domain/washdata.utils';
import { B, at } from './wash.fixture';

test('clean means the laundry is still inside: an attention badge and a glance, other done states are not', () => {
  const v = at('clean');
  assert.equal(v.loadInside, true);
  assert.equal(v.phase, 'done');
  assert.deepEqual([badgeOf(v).tone, badgeOf(v).attention, badgeOf(v).calm], ['done', true, false]);
  assert.deepEqual(
    [glanceOf(v, `sensor.${B}_state`)?.tone, glanceOf(v, `sensor.${B}_state`)?.entity],
    ['done', `sensor.${B}_state`],
  );
  assert.equal(washColor(v), WASH_COLOR.done);
  for (const s of ['finished', 'anti_wrinkle', 'idle', 'off'] as const)
    assert.equal(at(s).loadInside, false, s);
});

test('plain finished and idle shrink to a dot in a busy scene; a cycle under way, laundry inside and problems never do', () => {
  for (const s of ['finished', 'idle', 'off', 'unknown'] as const)
    assert.equal(badgeOf(at(s)).calm, true, s);
  for (const s of [
    'running',
    'starting',
    'ending',
    'paused',
    'user_paused',
    'delay_wait',
    'clean',
    'anti_wrinkle',
    'interrupted',
    'force_stopped',
  ] as const)
    assert.equal(badgeOf(at(s)).calm, false, s);
});

test('anti-wrinkle: a dryer still tumbling, green and calm', () => {
  const v = at('anti_wrinkle');
  assert.equal(v.phase, 'done');
  assert.equal(v.running, false);
  assert.deepEqual(
    [badgeOf(v).tone, badgeOf(v).attention, badgeOf(v).calm],
    ['done', false, false],
  );
});

test('interrupted and force stopped are problems (red, attention); idle, off and unknown are muted', () => {
  for (const state of ['interrupted', 'force_stopped'] as const) {
    const v = at(state);
    assert.equal(v.phase, 'problem');
    assert.deepEqual([badgeOf(v).tone, badgeOf(v).attention], ['problem', true]);
    assert.equal(washColor(v), WASH_COLOR.problem);
    assert.equal(glanceOf(v, 'x'), undefined);
  }
  for (const [state, phase] of [
    ['idle', 'idle'],
    ['off', 'off'],
    ['unknown', 'off'],
  ] as const) {
    const v = at(state);
    assert.equal(v.phase, phase);
    assert.equal(badgeOf(v).tone, 'muted');
  }
});

test('remaining time in plain words', () => {
  assert.equal(remainingWords(32), '32 min left');
  assert.equal(remainingWords(32.4), '32 min left');
  assert.equal(remainingWords(1), '1 min left');
  assert.equal(remainingWords(0.4), 'Finishing');
  assert.equal(remainingWords(0), 'Finishing');
  assert.equal(remainingWords(NaN), 'Finishing');
  assert.equal(remainingWords(65), '1 h 05 min left');
  assert.equal(remainingWords(120), '2 h 00 min left');
  assert.equal(remainingWords(59.6), '1 h 00 min left');
  assert.equal(readyAbout(new Date(2026, 10, 22, 21, 45).getTime()), 'ready about 21:45');
  assert.equal(readyAbout(new Date(2026, 10, 22, 7, 5).getTime()), 'ready about 07:05');
});

test('a cycle ending is noticed once: only from a cycle under way into a done state, never on first sight', () => {
  const live: WashState[] = ['starting', 'running', 'paused', 'user_paused', 'ending'];
  const done: WashState[] = ['finished', 'clean', 'anti_wrinkle'];
  for (const a of live) for (const b of done) assert.equal(cycleEnded(a, b), true, `${a} -> ${b}`);
  assert.equal(
    cycleEnded(undefined, 'finished'),
    false,
    'after a reload there is no earlier reading',
  );
  assert.equal(cycleEnded('finished', 'clean'), false);
  assert.equal(cycleEnded('finished', 'anti_wrinkle'), false);
  assert.equal(cycleEnded('idle', 'finished'), false);
  assert.equal(cycleEnded('running', 'interrupted'), false);
  assert.equal(cycleEnded('running', 'running'), false);
  assert.equal(
    cycleEnded('running', 'unavailable'),
    false,
    'a dropped connection is not the end of the cycle',
  );
  assert.equal(cycleEnded('unavailable', 'finished'), false);
});
