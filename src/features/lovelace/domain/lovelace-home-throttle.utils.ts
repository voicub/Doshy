// A throttle for service calls during a drag: the first value goes out at once, then at most one call per `ms` carrying the newest value, and `flush` sends the last value
// (the call on release) unless it is the one already sent. The clock and timers are injectable so tests need no real time. Pure apart from the timers it is given.

export type ThrottleTimers = {
  now(): number;
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
};

const REAL_TIMERS: ThrottleTimers = {
  now: () => Date.now(),
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (handle) => clearTimeout(handle as number),
};

export type Throttle<T> = {
  /** offer the newest value */ push(value: T): void;
  /** send the newest value now (a no-op when it was already sent) */ flush(): void;
  /** drop the value waiting to be sent */ cancel(): void;
};

export function createThrottle<T>(
  send: (value: T) => void,
  ms: number,
  timers: ThrottleTimers = REAL_TIMERS,
  same: (a: T, b: T) => boolean = Object.is,
): Throttle<T> {
  let latest: T | undefined;
  let waiting = false;
  let sent: { value: T } | null = null;
  let lastAt = Number.NEGATIVE_INFINITY;
  let handle: unknown;

  const fire = (): void => {
    if (handle !== undefined) timers.clear(handle);
    handle = undefined;
    if (!waiting) return;
    waiting = false;
    const value = latest as T;
    if (sent && same(sent.value, value)) return;
    sent = { value };
    lastAt = timers.now();
    send(value);
  };

  return {
    push(value) {
      latest = value;
      waiting = true;
      if (handle !== undefined) return;
      const wait = ms - (timers.now() - lastAt);
      if (wait <= 0) fire();
      else handle = timers.set(fire, wait);
    },
    flush: fire,
    cancel() {
      if (handle !== undefined) timers.clear(handle);
      handle = undefined;
      waiting = false;
    },
  };
}

/** One throttle per key (a light and what is being changed on it), made when first used. */
export class ThrottleBank<T> {
  private readonly throttles = new Map<string, Throttle<T>>();

  constructor(
    private readonly send: (key: string, value: T) => void,
    private readonly ms: number,
    private readonly same: (a: T, b: T) => boolean = Object.is,
    private readonly timers: ThrottleTimers = REAL_TIMERS,
  ) {}

  private of(key: string): Throttle<T> {
    let t = this.throttles.get(key);
    if (!t) {
      t = createThrottle<T>((v) => this.send(key, v), this.ms, this.timers, this.same);
      this.throttles.set(key, t);
    }
    return t;
  }

  push(key: string, value: T): void {
    this.of(key).push(value);
  }

  flush(key: string): void {
    this.throttles.get(key)?.flush();
  }

  flushAll(): void {
    for (const t of this.throttles.values()) t.flush();
  }
}
