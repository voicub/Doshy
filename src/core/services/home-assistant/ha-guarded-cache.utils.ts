// A cache for what Home Assistant answers that does not give up when Home Assistant is busy: callers asking together share one call (single flight), answers are reused for
// `ttlMs`, and when a call fails the last good answer is served (up to `staleMaxMs` old, `staleAt` says when it was read) instead of an error. Each key has a circuit breaker:
// while it is open nobody calls Home Assistant (the stale answer, or the last error, is served at once). A failure is logged once per incident (ha-log-throttle.utils.ts).
// After a failure, while a copy within `staleMaxMs` exists, no caller waits for Home Assistant any more: the copy is served at once and the next call (the probe) runs in the background.
// Never held: an HttpError (a home that is not set up, a token to enter again): that is not Home Assistant being busy, it goes to the caller as it is.
// A key nobody asked about for `staleMaxMs` is forgotten with its answer (a sweep that costs no timer while the cache is empty): past that age the copy is never served anyway.
import { sweepTimer } from '@/core/utils/sweep-timer.utils';
import { HttpError } from '@/core/services/http/http.errors';
import { circuitBreaker, type Breaker, type BreakerOptions } from './ha-breaker.utils';
import { haProblem, haRecovered } from './ha-log-throttle.utils';

export type Guarded<T> = { value: T; staleAt: number | null };

export type GuardedCache<T> = {
  /** The answer for `key`: from `load` when there is no fresh copy. `fresh` skips the ttl but still shares a running call and still respects the breaker. `staleAt` is null for an answer that is not stale. */
  get(key: string, load: () => Promise<T>, opts?: { fresh?: boolean }): Promise<Guarded<T>>;
  /** Expire every stored answer (something changed that makes them stale): the next read asks Home Assistant again, an expired one is only served as stale when that fails. */
  clear(): void;
};

export type GuardedCacheOptions = {
  /** Scope name in the log (`notifications`, `states`...): plain words, never a token or an address. */
  name: string;
  ttlMs: number;
  staleMaxMs: number;
  maxEntries: number;
  breaker?: Omit<BreakerOptions, 'now'>;
  now?: () => number;
  /** `who` is the cache key (a home id): incidents of different keys are logged apart. */
  report?: (scope: string, error: unknown, who: string) => void;
  recovered?: (scope: string, who: string) => void;
};

type Entry<T> = {
  breaker: Breaker;
  value?: T;
  at: number;
  used: number; // the last time anybody asked for this key
  expired?: boolean;
  lastError?: unknown;
  running?: Promise<Guarded<T>>;
};

export function guardedCache<T>(opts: GuardedCacheOptions): GuardedCache<T> {
  const { name, ttlMs, staleMaxMs, maxEntries, now = Date.now } = opts;
  const { report = haProblem, recovered = haRecovered } = opts;
  const entries = new Map<string, Entry<T>>();
  const arm = sweepTimer(() => {
    for (const [k, e] of entries) if (!e.running && now() - e.used >= staleMaxMs) entries.delete(k);
    return entries.size > 0;
  }, staleMaxMs);

  const entryOf = (key: string): Entry<T> => {
    const hit = entries.get(key);
    if (hit) {
      hit.used = now();
      return hit;
    }
    if (entries.size >= maxEntries) {
      for (const [k, e] of entries) if (!e.running && now() - e.at >= staleMaxMs) entries.delete(k);
      if (entries.size >= maxEntries) entries.delete(entries.keys().next().value as string); // oldest first
    }
    const made: Entry<T> = {
      breaker: circuitBreaker({ ...opts.breaker, now }),
      at: 0,
      used: now(),
    };
    entries.set(key, made);
    arm();
    return made;
  };

  const stale = (e: Entry<T>): Guarded<T> | null =>
    e.value !== undefined && now() - e.at <= staleMaxMs ? { value: e.value, staleAt: e.at } : null;

  /** One call to Home Assistant for this entry: its outcome updates the entry, the breaker and the log. */
  const start = (e: Entry<T>, key: string, load: () => Promise<T>): Promise<Guarded<T>> => {
    const running: Promise<Guarded<T>> = new Promise<T>((resolve) => resolve(load())).then(
      (value) => {
        if (e.running === running) {
          e.running = undefined; // after a clear() it is not this call any more: its answer only goes to its own callers
          e.value = value;
          e.at = now();
          e.expired = false;
          e.lastError = undefined;
        }
        e.breaker.success();
        recovered(name, key);
        return { value, staleAt: null };
      },
      (error: unknown) => {
        if (e.running === running) e.running = undefined;
        if (error instanceof HttpError) {
          e.breaker.success(); // not an outage: do not leave a half-open probe hanging
          throw error;
        }
        e.lastError = error;
        e.breaker.failure();
        report(name, error, key);
        const kept = stale(e);
        if (kept) return kept;
        throw error;
      },
    );
    e.running = running;
    return running;
  };

  return {
    get(key, load, o) {
      const e = entryOf(key);
      // The last call failed and there is a copy to show: nobody waits for a Home Assistant that is not answering. The call (a probe) runs in the background.
      const kept = e.lastError === undefined ? null : stale(e);
      if (e.running) return kept ? Promise.resolve(kept) : e.running;
      if (e.value !== undefined && !e.expired && !o?.fresh && now() - e.at < ttlMs)
        return Promise.resolve({ value: e.value, staleAt: null });
      if (!e.breaker.allow()) {
        const old = stale(e);
        return old
          ? Promise.resolve(old)
          : Promise.reject(e.lastError ?? new Error(`${name}: Home Assistant is not answering`));
      }
      const running = start(e, key, load);
      if (!kept) return running;
      running.catch(() => undefined); // its outcome still lands in the entry, the breaker and the log; a rejection is never unhandled
      return Promise.resolve(kept);
    },
    clear: () => {
      for (const e of entries.values()) {
        e.expired = true;
        e.running = undefined;
      }
    },
  };
}
