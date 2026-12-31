import { describe, expect, it, vi } from 'vitest';
import { guardedCache } from '@/core/services/home-assistant/ha-guarded-cache.utils';
import { HttpError } from '@/core/services/http/http.errors';

function setup(over: { ttlMs?: number; staleMaxMs?: number; maxEntries?: number } = {}) {
  let t = 1000;
  const report = vi.fn();
  const recovered = vi.fn();
  const cache = guardedCache<string>({
    name: 'scope',
    ttlMs: 10_000,
    staleMaxMs: 60_000,
    maxEntries: 4,
    now: () => t,
    report,
    recovered,
    ...over,
  });
  return { cache, report, recovered, tick: (ms: number) => (t += ms) };
}
const down = () => Promise.reject(new Error('down'));
/** Lets a call that runs in the background finish. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('guardedCache', () => {
  it('shares one call between callers asking together and keeps the answer for the ttl', async () => {
    const { cache, tick } = setup();
    const load = vi.fn(async () => 'v');
    const [a, b] = await Promise.all([cache.get('k', load), cache.get('k', load)]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(a).toEqual({ value: 'v', staleAt: null });
    expect(b).toBe(a);
    tick(9999);
    await cache.get('k', load);
    expect(load).toHaveBeenCalledTimes(1);
    tick(1);
    await cache.get('k', load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('skips the ttl for fresh but still joins a call that is running', async () => {
    const { cache } = setup();
    let n = 0;
    const load = vi.fn(async () => `v${++n}`);
    await cache.get('k', load);
    const [a, b] = await Promise.all([
      cache.get('k', load, { fresh: true }),
      cache.get('k', load, { fresh: true }),
    ]);
    expect(load).toHaveBeenCalledTimes(2);
    expect(a.value).toBe('v2');
    expect(b).toBe(a);
  });

  it('serves the last good answer as stale when a call fails, and reports the failure once', async () => {
    const { cache, tick, report } = setup();
    await cache.get('k', async () => 'good');
    const readAt = 1000;
    tick(20_000);
    const calls = await Promise.all([1, 2, 3].map(() => cache.get('k', down)));
    expect(calls.map((c) => c.value)).toEqual(['good', 'good', 'good']);
    expect(calls[0].staleAt).toBe(readAt);
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('rejects once the last good answer is older than the stale limit, and with no answer at all', async () => {
    const { cache, tick } = setup();
    await expect(cache.get('none', down)).rejects.toThrow('down');
    await cache.get('k', async () => 'good');
    tick(60_001);
    await expect(cache.get('k', down)).rejects.toThrow('down');
  });

  it('tells the log when it answers again', async () => {
    const { cache, tick, recovered } = setup();
    await cache.get('k', async () => 'a');
    tick(20_000);
    await cache.get('k', down);
    expect(recovered).toHaveBeenCalledTimes(1); // the first good call
    await cache.get('k', async () => 'b'); // stale at once, the probe runs in the background
    await settle();
    expect(recovered).toHaveBeenCalledTimes(2);
  });

  it('opens its breaker after three failures: stale (or the last error) at once, no call to Home Assistant', async () => {
    const { cache, tick } = setup();
    await cache.get('k', async () => 'good');
    tick(20_000);
    const load = vi.fn(down);
    for (let i = 0; i < 3; i++) {
      await cache.get('k', load);
      await settle();
    }
    expect(load).toHaveBeenCalledTimes(3);
    const served = await cache.get('k', load);
    expect(load).toHaveBeenCalledTimes(3);
    expect(served.staleAt).toBe(1000);
    await expect(cache.get('other', load)).rejects.toThrow('down'); // another key has its own breaker
    expect(load).toHaveBeenCalledTimes(4);
    for (let i = 0; i < 2; i++) await expect(cache.get('other', load)).rejects.toThrow('down');
    await expect(cache.get('other', load)).rejects.toThrow('down');
    expect(load).toHaveBeenCalledTimes(6);
  });

  it('lets one probe through after the pause and closes on its success', async () => {
    const { cache, tick } = setup();
    for (let i = 0; i < 3; i++) await cache.get('k', down).catch(() => undefined);
    tick(2000);
    const load = vi.fn(async () => 'back');
    expect((await cache.get('k', load)).value).toBe('back');
    expect((await cache.get('k', load, { fresh: true })).value).toBe('back');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('respects the breaker for fresh as well', async () => {
    const { cache } = setup();
    await cache.get('k', async () => 'good');
    for (let i = 0; i < 3; i++) await cache.get('k', down, { fresh: true });
    const load = vi.fn(async () => 'x');
    expect((await cache.get('k', load, { fresh: true })).staleAt).toBe(1000);
    expect(load).not.toHaveBeenCalled();
  });

  it('hands an HttpError to the caller untouched: not logged, not counted, not stale', async () => {
    const { cache, tick, report } = setup();
    await cache.get('k', async () => 'good');
    tick(20_000);
    const refusal = new HttpError(409, 'token', 'Enter the token again');
    for (let i = 0; i < 5; i++)
      await expect(cache.get('k', () => Promise.reject(refusal))).rejects.toBe(refusal);
    expect(report).not.toHaveBeenCalled();
  });

  it('expires every answer on clear() but still serves it as stale when the next call fails', async () => {
    const { cache } = setup();
    await cache.get('k', async () => 'old');
    cache.clear();
    const load = vi.fn(async () => 'new');
    expect((await cache.get('k', load)).value).toBe('new');
    cache.clear();
    expect((await cache.get('k', down)).value).toBe('new');
  });

  it('does not store an answer that was running when clear() was called', async () => {
    const { cache } = setup();
    let release: (v: string) => void = () => undefined;
    const slow = cache.get('k', () => new Promise<string>((r) => (release = r)));
    cache.clear();
    release('before');
    expect((await slow).value).toBe('before');
    const load = vi.fn(async () => 'after');
    expect((await cache.get('k', load)).value).toBe('after');
  });

  it('holds at most maxEntries keys, oldest first', async () => {
    const { cache } = setup({ maxEntries: 2 });
    const load = vi.fn(async () => 'v');
    for (const k of ['a', 'b', 'c']) await cache.get(k, load);
    await cache.get('c', load);
    await cache.get('b', load);
    expect(load).toHaveBeenCalledTimes(3);
    await cache.get('a', load);
    expect(load).toHaveBeenCalledTimes(4);
  });

  it('survives a loader that throws before returning a promise', async () => {
    const { cache } = setup();
    await expect(
      cache.get('k', () => {
        throw new Error('sync');
      }),
    ).rejects.toThrow('sync');
  });

  it('logs the incidents of different keys apart: a healthy key never ends the incident of another', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const cache = guardedCache<string>({
      name: 'keyed-scope',
      ttlMs: 10,
      staleMaxMs: 60_000,
      maxEntries: 4,
    });
    await cache.get('home-a', async () => 'ok');
    await cache.get('home-b', down).catch(() => undefined);
    expect(spy.mock.calls).toEqual([['keyed-scope: down']]);
    await cache.get('home-a', async () => 'ok', { fresh: true });
    expect(spy).toHaveBeenCalledTimes(1); // no false "answers again" for home-b
    await cache.get('home-b', down, { fresh: true }).catch(() => undefined);
    expect(spy).toHaveBeenCalledTimes(1); // still the same incident
    await cache.get('home-b', async () => 'back', { fresh: true });
    expect(spy.mock.calls.at(-1)).toEqual(['keyed-scope: Home Assistant answers again']);
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });

  it('hands the key to the reporter', async () => {
    const { cache, report, recovered } = setup();
    await cache.get('home-a', down).catch(() => undefined);
    await cache.get('home-a', async () => 'x');
    expect(report).toHaveBeenCalledWith('scope', expect.any(Error), 'home-a');
    expect(recovered).toHaveBeenCalledWith('scope', 'home-a');
  });

  describe('after a failure, with a copy to show', () => {
    async function failed() {
      const t = setup();
      await t.cache.get('k', async () => 'good');
      t.tick(20_000);
      await t.cache.get('k', down); // the first failure: this caller waited for it
      return t;
    }

    it('serves 5 concurrent callers the copy at once while a probe is running, and the probe refreshes the entry', async () => {
      const { cache, tick, report } = await failed();
      let finish: (v: string) => void = () => undefined;
      const probe = vi.fn(() => new Promise<string>((resolve) => (finish = resolve)));
      const replies = await Promise.all([1, 2, 3, 4, 5].map(() => cache.get('k', probe)));
      for (const r of replies) expect(r).toEqual({ value: 'good', staleAt: 1000 });
      expect(probe).toHaveBeenCalledTimes(1); // the others did not start another call
      finish('new');
      await settle();
      expect(await cache.get('k', probe)).toEqual({ value: 'new', staleAt: null });
      expect(report).toHaveBeenCalledTimes(1);
      tick(1);
    });

    it('does not make a fresh request wait either', async () => {
      const { cache } = await failed();
      const probe = vi.fn(() => new Promise<string>(() => undefined));
      expect(await cache.get('k', probe, { fresh: true })).toEqual({
        value: 'good',
        staleAt: 1000,
      });
      expect(probe).toHaveBeenCalledTimes(1);
    });

    it('never leaves the rejection of the background call unhandled, and counts and logs it like any failure', async () => {
      const unhandled = vi.fn();
      process.on('unhandledRejection', unhandled);
      const { cache, report } = await failed();
      for (let i = 0; i < 3; i++) {
        expect((await cache.get('k', down)).staleAt).toBe(1000);
        await settle();
      }
      process.off('unhandledRejection', unhandled);
      expect(unhandled).not.toHaveBeenCalled();
      expect(report).toHaveBeenCalledTimes(3); // the first failure and two probes: the breaker opened, the third did not call
      const load = vi.fn(down);
      expect((await cache.get('k', load)).staleAt).toBe(1000); // the breaker is open now
      expect(load).not.toHaveBeenCalled();
    });

    it('still waits for the call when there is no copy at all, and rejects', async () => {
      const { cache } = setup();
      await expect(cache.get('none', down)).rejects.toThrow('down');
      const load = vi.fn(down);
      await expect(cache.get('none', load)).rejects.toThrow('down'); // lastError is set, but there is nothing to show
      expect(load).toHaveBeenCalledTimes(1);
    });

    it('lets callers join the running call while Home Assistant is healthy', async () => {
      const { cache, tick } = setup();
      await cache.get('k', async () => 'good');
      tick(20_000);
      let finish: (v: string) => void = () => undefined;
      const load = vi.fn(() => new Promise<string>((resolve) => (finish = resolve)));
      const both = Promise.all([cache.get('k', load), cache.get('k', load)]);
      finish('new');
      expect((await both).map((r) => r.value)).toEqual(['new', 'new']);
      expect(load).toHaveBeenCalledTimes(1);
    });

    it('serves a copy that is too old no more: the callers wait for the call again', async () => {
      const { cache, tick } = await failed();
      tick(60_000);
      await expect(cache.get('k', down)).rejects.toThrow('down');
    });
  });
});

describe('guardedCache sweep', () => {
  it('forgets a key nobody asked about for staleMaxMs and then holds no timer', async () => {
    vi.useFakeTimers();
    try {
      let t = 1000;
      const cache = guardedCache<string>({
        name: 'scope',
        ttlMs: 1000,
        staleMaxMs: 60_000,
        maxEntries: 4,
        now: () => t,
        report: vi.fn(),
        recovered: vi.fn(),
      });
      await cache.get('k', async () => 'v');
      expect(vi.getTimerCount()).toBe(1);
      t += 30_000;
      vi.advanceTimersByTime(60_000); // the sweep runs: the key was asked about 30 s ago only, so it stays
      expect(vi.getTimerCount()).toBe(1);
      t += 40_000;
      vi.advanceTimersByTime(60_000); // now it is 70 s old: dropped
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
