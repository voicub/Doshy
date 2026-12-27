import assert from 'node:assert/strict';
import { afterEach, beforeEach, test, vi } from 'vitest';
import { gateInView } from '@/core/utils/in-view.utils';

class FakeObserver {
  static last: FakeObserver;
  watched: Element | null = null;
  disconnected = false;
  constructor(private readonly on: (entries: { isIntersecting: boolean }[]) => void) {
    FakeObserver.last = this;
  }
  observe(el: Element): void {
    this.watched = el;
  }
  disconnect(): void {
    this.disconnected = true;
  }
  report(isIntersecting: boolean): void {
    this.on([{ isIntersecting }]);
  }
}

let hidden = false;
beforeEach(() => {
  vi.useFakeTimers();
  hidden = false;
  vi.stubGlobal('IntersectionObserver', FakeObserver);
  vi.stubGlobal('document', {
    get hidden() {
      return hidden;
    },
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('ticks while in sight, nothing while scrolled away, one tick the moment it is back', () => {
  const tick = vi.fn();
  const el = {} as Element;
  const gate = gateInView(el, tick, 1500);
  const io = FakeObserver.last;
  assert.equal(io.watched, el);
  gate.tick();
  assert.equal(tick.mock.calls.length, 1, 'a card is asked for before the observer has spoken');
  io.report(false);
  vi.advanceTimersByTime(3000);
  gate.tick();
  vi.advanceTimersByTime(3000);
  gate.tick();
  assert.equal(tick.mock.calls.length, 1, 'nothing while out of sight');
  io.report(true);
  io.report(true);
  assert.equal(tick.mock.calls.length, 2, 'one tick when back, however often it says so');
  gate.stop();
  assert.equal(io.disconnected, true);
});

test('never twice within the gap: a tick of the poll right after the one of the comeback is skipped', () => {
  const tick = vi.fn();
  const gate = gateInView({} as Element, tick, 1500);
  const io = FakeObserver.last;
  io.report(false);
  io.report(true);
  assert.equal(tick.mock.calls.length, 1);
  vi.advanceTimersByTime(1000);
  gate.tick();
  assert.equal(tick.mock.calls.length, 1);
  vi.advanceTimersByTime(600);
  gate.tick();
  assert.equal(tick.mock.calls.length, 2);
});

test('reports that arrive while the page is hidden change nothing: showing it again refreshes through the poll at once', () => {
  const tick = vi.fn();
  const gate = gateInView({} as Element, tick, 1500);
  const io = FakeObserver.last;
  gate.tick();
  hidden = true;
  io.report(false);
  io.report(true);
  assert.equal(tick.mock.calls.length, 1);
  hidden = false;
  vi.advanceTimersByTime(5000);
  gate.tick();
  assert.equal(
    tick.mock.calls.length,
    2,
    'the poll ticks once when the page is shown, the card is still in sight',
  );
});

test('without IntersectionObserver the card counts as in sight', () => {
  vi.stubGlobal('IntersectionObserver', undefined);
  const tick = vi.fn();
  const gate = gateInView({} as Element, tick, 1500);
  gate.tick();
  gate.stop();
  assert.equal(tick.mock.calls.length, 1);
});
