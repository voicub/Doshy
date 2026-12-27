// A circuit breaker for one thing that can be down (one home's Home Assistant, one scope). After `failuresToOpen` failures in a row it opens: `allow()` says no
// for a while, so a busy Home Assistant is left alone instead of being asked by every poll. The pause starts at `baseMs`, doubles with every failed probe, stops at `maxMs`.
// When it ends the breaker is half-open: exactly one caller is allowed through as a probe; its `success()` closes the breaker, its `failure()` opens it for twice as long.
export type BreakerState = 'closed' | 'open' | 'half-open';

export type Breaker = {
  /** Whether a call may be made now. In the half-open state only the first caller gets true until it reports back. */
  allow(): boolean;
  success(): void;
  failure(): void;
  readonly state: BreakerState;
};

export type BreakerOptions = {
  failuresToOpen?: number;
  baseMs?: number;
  maxMs?: number;
  now?: () => number;
};

export function circuitBreaker(opts: BreakerOptions = {}): Breaker {
  const { failuresToOpen = 3, baseMs = 2000, maxMs = 60_000, now = Date.now } = opts;
  let failures = 0;
  let openUntil = 0; // 0: never opened
  let pause = baseMs;
  let probing = false;

  const state = (): BreakerState =>
    openUntil === 0 ? 'closed' : now() < openUntil ? 'open' : 'half-open';
  const open = (ms: number) => {
    pause = ms;
    openUntil = now() + ms;
    probing = false;
  };

  return {
    allow() {
      const s = state();
      if (s === 'closed') return true;
      if (s === 'open' || probing) return false;
      probing = true;
      return true;
    },
    success() {
      failures = 0;
      openUntil = 0;
      pause = baseMs;
      probing = false;
    },
    failure() {
      if (state() === 'closed') {
        if (++failures >= failuresToOpen) open(baseMs);
      } else if (probing) open(Math.min(pause * 2, maxMs));
    },
    get state() {
      return state();
    },
  };
}
