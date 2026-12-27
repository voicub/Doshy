import { afterEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { backoffMs, later } from '@/core/services/home-assistant/ha-ws-timing.utils';

afterEach(() => {
  vi.useRealTimers();
});

test('the pause doubles from one second to a cap of 30 seconds', () => {
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6, 7, 20].map((n) => backoffMs(n, () => 0)),
    [1000, 2000, 4000, 8000, 15_000, 15_000, 15_000, 15_000],
  );
});

test('the jitter adds between nothing and 20 percent', () => {
  assert.equal(
    backoffMs(3, () => 0.5),
    4400,
  );
  assert.ok(Math.abs(backoffMs(3, () => 1) - 4800) < 1e-9);
  const real = backoffMs(6);
  assert.ok(real >= 15_000 && real <= 18_000);
});

test('a later() timer does not keep the process alive', () => {
  vi.useFakeTimers();
  let ran = 0;
  const timer = later(() => ran++, 100);
  assert.equal(timer.hasRef(), false);
  vi.advanceTimersByTime(100);
  assert.equal(ran, 1);
});
