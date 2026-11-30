// A small async cache for Home Assistant history and statistics answers: the same request inside the time to live shares one answer (and one in-flight promise), a failed
// request is never kept, and the cache is bounded. The clock is injected so tests need no waiting. Pure (no I/O of its own).

export type AsyncCache<T> = {
  get(key: string, load: () => Promise<T>): Promise<T>;
  clear(): void;
  readonly size: number;
};

export function createAsyncCache<T>(
  ttlMs: number,
  max = 60,
  now: () => number = Date.now,
): AsyncCache<T> {
  const entries = new Map<string, { at: number; value: Promise<T> }>();
  return {
    get(key, load) {
      const hit = entries.get(key);
      if (hit && now() - hit.at < ttlMs) return hit.value;
      const value = load();
      entries.set(key, { at: now(), value });
      value.catch(() => {
        if (entries.get(key)?.value === value) entries.delete(key);
      });
      while (entries.size > max) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) break;
        entries.delete(oldest);
      }
      return value;
    },
    clear: () => entries.clear(),
    get size() {
      return entries.size;
    },
  };
}

/** Calls are spaced at least `minGapMs` apart: returns how long to wait before the next one may start (0 when free), and books the slot. */
export function createThrottle(minGapMs: number, now: () => number = Date.now): () => number {
  let next = 0;
  return () => {
    const t = now();
    const wait = Math.max(0, next - t);
    next = Math.max(next, t) + minGapMs;
    return wait;
  };
}
