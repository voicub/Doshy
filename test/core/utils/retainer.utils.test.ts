import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createRetainer } from '@/core/utils/retainer.utils';

function counted() {
  const calls = { start: 0, stop: 0 };
  const retain = createRetainer(
    () => calls.start++,
    () => calls.stop++,
  );
  return { calls, retain };
}

test('the first consumer starts, the last one stops, the ones between do nothing', () => {
  const { calls, retain } = counted();
  const a = retain();
  const b = retain();
  assert.deepEqual(calls, { start: 1, stop: 0 });
  a();
  assert.deepEqual(calls, { start: 1, stop: 0 });
  b();
  assert.deepEqual(calls, { start: 1, stop: 1 });
});

test('a release is idempotent: a second call of the same release does not steal another consumer', () => {
  const { calls, retain } = counted();
  const a = retain();
  const b = retain();
  a();
  a();
  assert.equal(calls.stop, 0);
  b();
  assert.equal(calls.stop, 1);
});

test('after a full release the next consumer starts again (remount, StrictMode)', () => {
  const { calls, retain } = counted();
  retain()();
  retain()();
  assert.deepEqual(calls, { start: 2, stop: 2 });
});

test('retain, release, retain overlapped keeps one running set', () => {
  const { calls, retain } = counted();
  const first = retain();
  first();
  const second = retain();
  assert.equal(calls.start - calls.stop, 1);
  second();
  assert.equal(calls.start - calls.stop, 0);
});
