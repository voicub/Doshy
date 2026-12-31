import { sweepTimer } from '@/core/utils/sweep-timer.utils';

// A server-side map for what is expensive to hold and cheap to rebuild (a parsed entity list, a shaped answer): at most `maxEntries` keys (the least recently used goes first)
// and every entry forgotten `ttlMs` after it was last stored or read, by a sweep that costs no timer while the map is empty. `get` counts as use; `set` replaces and refreshes.
export type ExpiringMap<V> = {
  get(key: string): V | undefined;
  set(key: string, value: V): void;
  delete(key: string): void;
  clear(): void;
  readonly size: number;
};

export function expiringMap<V>(
  maxEntries: number,
  ttlMs: number,
  now: () => number = Date.now,
): ExpiringMap<V> {
  const entries = new Map<string, { at: number; value: V }>();
  const arm = sweepTimer(() => {
    for (const [k, e] of entries) if (now() - e.at >= ttlMs) entries.delete(k);
    return entries.size > 0;
  }, ttlMs);
  const touch = (key: string, value: V): void => {
    entries.delete(key); // re-inserting moves the key to the back of the eviction order
    entries.set(key, { at: now(), value });
  };
  return {
    get(key) {
      const e = entries.get(key);
      if (!e) return undefined;
      if (now() - e.at >= ttlMs) {
        entries.delete(key);
        return undefined;
      }
      touch(key, e.value);
      return e.value;
    },
    set(key, value) {
      if (!entries.has(key) && entries.size >= maxEntries)
        entries.delete(entries.keys().next().value as string);
      touch(key, value);
      arm();
    },
    delete: (key) => void entries.delete(key),
    clear: () => entries.clear(),
    get size() {
      return entries.size;
    },
  };
}
