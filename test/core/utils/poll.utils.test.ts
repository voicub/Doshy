import assert from 'node:assert/strict';
import { afterEach, beforeEach, test, vi } from 'vitest';
import { pollDelay, startPolling } from '@/core/utils/poll.utils';

class FakeDocument extends EventTarget {
  hidden = false;
  show(hidden: boolean): void {
    this.hidden = hidden;
    this.dispatchEvent(new Event('visibilitychange'));
  }
}

let doc: FakeDocument;
beforeEach(() => {
  vi.useFakeTimers();
  doc = new FakeDocument();
  vi.stubGlobal('document', doc);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('pollDelay spreads by the jitter and never goes under half the period', () => {
  assert.equal(
    pollDelay(1000, 0.2, () => 0.5),
    1000,
  );
  assert.equal(
    pollDelay(1000, 0.2, () => 0),
    800,
  );
  assert.equal(
    pollDelay(1000, 0.2, () => 1),
    1200,
  );
  assert.equal(
    pollDelay(1000, 0.9, () => 0),
    500,
    'a wild jitter is cut at half',
  );
  assert.equal(
    pollDelay(1000, 0, () => 0.9),
    1000,
  );
});

test('ticks now and then after every period, until stopped', async () => {
  const tick = vi.fn();
  const stop = startPolling(tick, 1000, { jitter: 0 });
  await vi.advanceTimersByTimeAsync(0);
  assert.equal(tick.mock.calls.length, 1);
  await vi.advanceTimersByTimeAsync(2500);
  assert.equal(tick.mock.calls.length, 3);
  stop();
  await vi.advanceTimersByTimeAsync(5000);
  assert.equal(tick.mock.calls.length, 3);
  assert.equal(vi.getTimerCount(), 0);
});

test('immediate false waits one period for the first tick', async () => {
  const tick = vi.fn();
  const stop = startPolling(tick, 1000, { jitter: 0, immediate: false });
  await vi.advanceTimersByTimeAsync(999);
  assert.equal(tick.mock.calls.length, 0);
  await vi.advanceTimersByTimeAsync(1);
  assert.equal(tick.mock.calls.length, 1);
  stop();
});

test('nothing runs while hidden; showing the page ticks once at once', async () => {
  const tick = vi.fn();
  const stop = startPolling(tick, 1000, { jitter: 0 });
  await vi.advanceTimersByTimeAsync(0);
  doc.show(true);
  await vi.advanceTimersByTimeAsync(10_000);
  assert.equal(tick.mock.calls.length, 1, 'no tick and no timer while hidden');
  assert.equal(vi.getTimerCount(), 0);
  doc.show(false);
  await vi.advanceTimersByTimeAsync(0);
  assert.equal(tick.mock.calls.length, 2);
  await vi.advanceTimersByTimeAsync(1000);
  assert.equal(tick.mock.calls.length, 3, 'and the rhythm goes on, from one chain only');
  stop();
});

test('starting hidden waits for the page to be shown', async () => {
  doc.hidden = true;
  const tick = vi.fn();
  const stop = startPolling(tick, 1000);
  await vi.advanceTimersByTimeAsync(5000);
  assert.equal(tick.mock.calls.length, 0);
  doc.show(false);
  await vi.advanceTimersByTimeAsync(0);
  assert.equal(tick.mock.calls.length, 1);
  stop();
});

test('a tick that returns a promise delays the next one until it settles', async () => {
  let release: () => void = () => undefined;
  const tick = vi.fn(() => new Promise<void>((r) => (release = r)));
  const stop = startPolling(tick, 1000, { jitter: 0 });
  await vi.advanceTimersByTimeAsync(5000);
  assert.equal(tick.mock.calls.length, 1);
  release();
  await vi.advanceTimersByTimeAsync(1000);
  assert.equal(tick.mock.calls.length, 2);
  stop();
});

test('a failing tick does not end the polling; stop removes the listener', async () => {
  const tick = vi.fn(() => Promise.reject(new Error('down')));
  const stop = startPolling(tick, 1000, { jitter: 0 });
  await vi.advanceTimersByTimeAsync(2500);
  assert.equal(tick.mock.calls.length, 3);
  stop();
  doc.show(false);
  await vi.advanceTimersByTimeAsync(5000);
  assert.equal(tick.mock.calls.length, 3);
});
