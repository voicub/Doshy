import { describe, expect, it } from 'vitest';
import { circuitBreaker } from '@/core/services/home-assistant/ha-breaker.utils';

function setup() {
  let t = 1000;
  const breaker = circuitBreaker({ now: () => t });
  return { breaker, tick: (ms: number) => (t += ms) };
}

describe('circuitBreaker', () => {
  it('stays closed below three failures and a success resets the count', () => {
    const { breaker } = setup();
    breaker.failure();
    breaker.failure();
    expect(breaker.state).toBe('closed');
    breaker.success();
    breaker.failure();
    breaker.failure();
    expect(breaker.state).toBe('closed');
    expect(breaker.allow()).toBe(true);
  });

  it('opens after three failures in a row and refuses calls', () => {
    const { breaker } = setup();
    for (let i = 0; i < 3; i++) breaker.failure();
    expect(breaker.state).toBe('open');
    expect(breaker.allow()).toBe(false);
  });

  it('goes half-open after the pause and lets exactly one probe through', () => {
    const { breaker, tick } = setup();
    for (let i = 0; i < 3; i++) breaker.failure();
    tick(1999);
    expect(breaker.allow()).toBe(false);
    tick(1);
    expect(breaker.state).toBe('half-open');
    expect(breaker.allow()).toBe(true);
    expect(breaker.allow()).toBe(false);
    expect(breaker.allow()).toBe(false);
  });

  it('closes again when the probe succeeds', () => {
    const { breaker, tick } = setup();
    for (let i = 0; i < 3; i++) breaker.failure();
    tick(2000);
    breaker.allow();
    breaker.success();
    expect(breaker.state).toBe('closed');
    expect(breaker.allow()).toBe(true);
    expect(breaker.allow()).toBe(true);
  });

  it('doubles the pause with every failed probe up to the cap, and starts over after a success', () => {
    const { breaker, tick } = setup();
    for (let i = 0; i < 3; i++) breaker.failure();
    for (const pause of [4000, 8000, 16_000, 32_000, 60_000, 60_000]) {
      tick(pause === 4000 ? 2000 : pause === 60_000 ? 60_000 : pause / 2);
      expect(breaker.allow()).toBe(true);
      breaker.failure();
      tick(pause - 1);
      expect(breaker.state).toBe('open');
      tick(1);
      expect(breaker.state).toBe('half-open');
    }
    expect(breaker.allow()).toBe(true);
    breaker.success();
    for (let i = 0; i < 3; i++) breaker.failure();
    tick(2000);
    expect(breaker.state).toBe('half-open');
  });

  it('ignores a failure that is reported while it is open and not probing', () => {
    const { breaker, tick } = setup();
    for (let i = 0; i < 3; i++) breaker.failure();
    breaker.failure();
    tick(2000);
    expect(breaker.state).toBe('half-open');
  });
});
