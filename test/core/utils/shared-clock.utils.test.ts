import assert from 'node:assert/strict';
import { afterEach, beforeEach, test, vi } from 'vitest';
import { subscribeClock } from '@/core/utils/shared-clock.utils';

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
  vi.stubGlobal('window', globalThis);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('every subscriber of a period shares one timer', () => {
  const a = vi.fn();
  const b = vi.fn();
  const stopA = subscribeClock(1000, a);
  const stopB = subscribeClock(1000, b);
  assert.equal(vi.getTimerCount(), 1);
  vi.advanceTimersByTime(3000);
  assert.equal(a.mock.calls.length, 3);
  assert.equal(b.mock.calls.length, 3);
  stopA();
  vi.advanceTimersByTime(1000);
  assert.equal(a.mock.calls.length, 3);
  assert.equal(b.mock.calls.length, 4);
  stopB();
  assert.equal(vi.getTimerCount(), 0, 'the last subscriber stops the timer');
});

test('different periods run on their own timers', () => {
  const fast = vi.fn();
  const slow = vi.fn();
  const stops = [subscribeClock(1000, fast), subscribeClock(5000, slow)];
  assert.equal(vi.getTimerCount(), 2);
  vi.advanceTimersByTime(5000);
  assert.equal(fast.mock.calls.length, 5);
  assert.equal(slow.mock.calls.length, 1);
  stops.forEach((stop) => stop());
  assert.equal(vi.getTimerCount(), 0);
});

test('nothing runs while the page is hidden and showing it ticks once at once', () => {
  const tick = vi.fn();
  const stop = subscribeClock(1000, tick);
  doc.show(true);
  assert.equal(vi.getTimerCount(), 0);
  vi.advanceTimersByTime(60_000);
  assert.equal(tick.mock.calls.length, 0);
  doc.show(false);
  assert.equal(tick.mock.calls.length, 1, 'caught up at once');
  assert.equal(vi.getTimerCount(), 1);
  vi.advanceTimersByTime(2000);
  assert.equal(tick.mock.calls.length, 3);
  stop();
  assert.equal(vi.getTimerCount(), 0);
});

test('subscribing while hidden starts no timer until the page is shown', () => {
  doc.hidden = true;
  const tick = vi.fn();
  const stop = subscribeClock(1000, tick);
  assert.equal(vi.getTimerCount(), 0);
  doc.show(false);
  assert.equal(vi.getTimerCount(), 1);
  stop();
});

test('unsubscribing twice is harmless', () => {
  const stop = subscribeClock(1000, vi.fn());
  stop();
  stop();
  assert.equal(vi.getTimerCount(), 0);
});
