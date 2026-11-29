import assert from 'node:assert/strict';
import { test } from 'vitest';
import { MAX_WHY } from '@/features/appliances/domain/curtain-automation.constants';
import {
  lastActionsOf,
  parseCurtainStatus,
  parseCurtainStore,
  trimCurtainStore,
  type CurtainAutoStore,
} from '@/features/appliances/domain/curtain-automation.model';

const entry = (why: string) => ({ memory: {}, last: { at: 1, action: 'close' as const, why } });

test('a missing, damaged or oddly shaped row is an empty store', () => {
  for (const text of [undefined, 'garbage', 'null', '5', '{"items":5}', '{"items":[]}', '{}'])
    assert.deepEqual(parseCurtainStore(text), { items: {} }, String(text));
});

test('a stored row comes back as written', () => {
  const store: CurtainAutoStore = { items: { a: entry('Closed at dawn') } };
  assert.deepEqual(parseCurtainStore(JSON.stringify(store)), store);
});

test('trimming keeps the curtains still in the plan and cuts every text short', () => {
  const store: CurtainAutoStore = {
    items: { a: entry('x'.repeat(500)), gone: entry('old'), b: { memory: {} } },
  };
  const trimmed = trimCurtainStore(store, ['a', 'b', 'missing']);
  assert.deepEqual(Object.keys(trimmed.items), ['a', 'b']);
  assert.equal(trimmed.items.a.last?.why.length, MAX_WHY);
  assert.equal(store.items.a.last?.why.length, 500, 'the original is not changed');
});

test('last actions are the entries that have a timed note', () => {
  const store = {
    items: { a: entry('Closed'), b: { memory: {} }, c: { memory: {}, last: { at: 'soon' } } },
  } as unknown as CurtainAutoStore;
  assert.deepEqual(lastActionsOf(store), { a: { at: 1, action: 'close', why: 'Closed' } });
});

test('the status needs its four fields, and an item that is not shaped like a note is left out', () => {
  const payload = {
    running: true,
    off: false,
    haConfigured: true,
    items: {
      a: { at: 5, action: 'open', why: 'Open again' },
      b: { at: 5, action: 'dance', why: 'x' },
      c: 'junk',
      d: { at: '5', action: 'open', why: 'x' },
    },
  };
  assert.deepEqual(parseCurtainStatus(payload), {
    running: true,
    off: false,
    haConfigured: true,
    items: { a: { at: 5, action: 'open', why: 'Open again' } },
  });
  for (const bad of [
    null,
    'x',
    {},
    { ...payload, items: 5 },
    { ...payload, running: 'yes' },
    { ...payload, off: undefined },
    { ...payload, haConfigured: 1 },
  ])
    assert.equal(parseCurtainStatus(bad), undefined);
});
