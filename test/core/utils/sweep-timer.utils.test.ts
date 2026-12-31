import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sweepTimer } from '@/core/utils/sweep-timer.utils';

describe('sweepTimer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('costs no timer until armed, and arming twice waits for one timer', () => {
    const sweep = vi.fn(() => false);
    const arm = sweepTimer(sweep, 5000);
    expect(vi.getTimerCount()).toBe(0);
    arm();
    arm();
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(5000);
    expect(sweep).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps sweeping while something is left, then stops by itself', () => {
    let left = 3;
    const sweep = vi.fn(() => --left > 0);
    sweepTimer(sweep, 2000)();
    vi.advanceTimersByTime(60_000);
    expect(sweep).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('never sweeps faster than once a second, whatever the age asked for (a 0 ms ttl must not spin)', () => {
    const sweep = vi.fn(() => true);
    sweepTimer(sweep, 0)();
    vi.advanceTimersByTime(999);
    expect(sweep).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(sweep).toHaveBeenCalledTimes(1);
  });

  it('can be armed again after it stopped', () => {
    const sweep = vi.fn(() => false);
    const arm = sweepTimer(sweep, 1000);
    arm();
    vi.advanceTimersByTime(1000);
    arm();
    vi.advanceTimersByTime(1000);
    expect(sweep).toHaveBeenCalledTimes(2);
  });

  it('does not keep the process alive', () => {
    const unref = vi.spyOn(globalThis, 'setTimeout');
    sweepTimer(() => false, 1000)();
    const timer = unref.mock.results[0].value as { hasRef(): boolean };
    expect(timer.hasRef()).toBe(false);
  });
});
