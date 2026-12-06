import { test } from 'vitest';
import assert from 'node:assert/strict';
import { sharedMediaQuery } from '@/core/utils/shared-media-query.utils';

/** A MediaQueryList stand-in that counts its listeners. */
function fakeList(initial: boolean) {
  const listeners = new Set<() => void>();
  const list = {
    matches: initial,
    addEventListener: (_: string, fn: () => void) => void listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => void listeners.delete(fn),
  };
  return {
    list: list as unknown as MediaQueryList,
    listeners,
    flip: () => {
      list.matches = !list.matches;
      listeners.forEach((fn) => fn());
    },
  };
}

test('many subscribers share one list and one listener', () => {
  const fake = fakeList(false);
  let made = 0;
  const q = sharedMediaQuery('(x)', () => {
    made++;
    return fake.list;
  });
  const seen: number[] = [0, 0, 0];
  const off = seen.map((_, i) => q.subscribe(() => void seen[i]++));
  assert.equal(made, 1, 'one MediaQueryList');
  assert.equal(fake.listeners.size, 1, 'one listener');
  assert.equal(q.get(), false);
  fake.flip();
  assert.equal(q.get(), true);
  assert.deepEqual(seen, [1, 1, 1], 'everybody hears the change');
  off[0]();
  fake.flip();
  assert.deepEqual(seen, [1, 2, 2]);
  off[1]();
  off[2]();
  assert.equal(fake.listeners.size, 0, 'the last one out removes the listener');
});

test('nothing is created until somebody reads', () => {
  let made = 0;
  sharedMediaQuery('(x)', () => {
    made++;
    return fakeList(true).list;
  });
  assert.equal(made, 0);
});
