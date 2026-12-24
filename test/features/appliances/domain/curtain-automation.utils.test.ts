import assert from 'node:assert/strict';
import { test } from 'vitest';
import { MAX_BACKOFF_MS, TICK_MS } from '@/features/appliances/domain/curtain-automation.constants';
import {
  automationOff,
  curtainsOf,
  nextDelay,
} from '@/features/appliances/domain/curtain-automation.utils';
import { curtainItem, planWith } from '@test/features/appliances/data/curtain-automation.harness';

test('curtainsOf takes window curtains with a linked cover and the dawn rule on, and nothing else', () => {
  const plan = planWith([
    curtainItem('a'),
    curtainItem('b', { params: { blackoutEntity: 'cover.b2', blackoutOpenAt: '18:30' } }),
    curtainItem('off', { params: { blackoutEntity: 'cover.x', blackoutDawn: false } }),
    curtainItem('sw', { params: { blackoutEntity: 'switch.motor' } }),
    curtainItem('none', { params: {} }),
    curtainItem('noparams', { params: undefined }),
    curtainItem('badid', { params: { blackoutEntity: 'cover.Bad Id' } }),
    curtainItem('sofa', { kind: 'lv_sofa' }),
    { kind: 'lv_sheer_curtain_door', params: { blackoutEntity: 'cover.noid' } },
    null,
    'junk',
  ]);
  assert.deepEqual(curtainsOf(plan), [
    { id: 'a', entity: 'cover.blind', rule: { dawn: true, openAt: undefined } },
    { id: 'b', entity: 'cover.b2', rule: { dawn: true, openAt: '18:30' } },
  ]);
  assert.deepEqual(curtainsOf('not json'), []);
  assert.deepEqual(curtainsOf('{}'), []);
  assert.deepEqual(curtainsOf('{"items":5}'), []);
});

test('curtainsOf drives at most 100 curtains', () => {
  const items = Array.from({ length: 130 }, (_, i) =>
    curtainItem(`c${i}`, { params: { blackoutEntity: `cover.c${i}` } }),
  );
  assert.equal(curtainsOf(planWith(items)).length, 100);
});

test('backoff: a minute, doubling after each failed look, at most 15 minutes', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 20].map(nextDelay), [
    TICK_MS,
    2 * TICK_MS,
    4 * TICK_MS,
    8 * TICK_MS,
    MAX_BACKOFF_MS,
    MAX_BACKOFF_MS,
    MAX_BACKOFF_MS,
  ]);
});

test('HOUSEY_AUTOMATION=off in any case or with spaces switches the rule off; anything else leaves it on', () => {
  assert.equal(automationOff({ HOUSEY_AUTOMATION: ' OFF ' }), true);
  assert.equal(automationOff({ HOUSEY_AUTOMATION: 'off' }), true);
  assert.equal(automationOff({ HOUSEY_AUTOMATION: 'on' }), false);
  assert.equal(automationOff({}), false);
});

test('a real-model curtain is driven only when its item says it is a sun-blocking one', () => {
  const model = (id: string, params: Record<string, unknown>, over: Record<string, unknown> = {}) =>
    curtainItem(id, { kind: 'my_drape_abcd', ...over, params });
  const plan = planWith([
    model('heavy', { curtainRole: 'blackout', blackoutEntity: 'cover.heavy' }),
    model('nolink', { curtainRole: 'blackout' }),
    model('sheer', { curtainRole: 'sheer', blackoutEntity: 'cover.left_over' }),
    model('unset', { blackoutEntity: 'cover.left_over' }),
    model('off', { curtainRole: 'blackout', blackoutEntity: 'cover.o', blackoutDawn: false }),
    model('plain', { curtainRole: 'plain', blackoutEntity: 'cover.p' }),
  ]);
  assert.deepEqual(curtainsOf(plan), [
    { id: 'heavy', entity: 'cover.heavy', rule: { dawn: true, openAt: undefined } },
  ]);
});
