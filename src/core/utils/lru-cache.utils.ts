/**
 * A Map that holds at most `max` entries: `get` and `set` make a key the newest, the oldest key goes when a new one does not fit.
 * `onEvict` runs for every entry that leaves (evicted, replaced by another value, or cleared), so a cache of GPU or canvas objects can free them.
 */
export type LruCache<K, V> = {
  get(key: K): V | undefined;
  set(key: K, value: V): void;
  clear(): void;
  readonly size: number;
};

export function lruCache<K, V>(max: number, onEvict?: (value: V, key: K) => void): LruCache<K, V> {
  const entries = new Map<K, V>();
  return {
    get(key) {
      if (!entries.has(key)) return undefined;
      const value = entries.get(key) as V;
      entries.delete(key);
      entries.set(key, value);
      return value;
    },
    set(key, value) {
      const old = entries.get(key);
      if (entries.has(key)) {
        entries.delete(key);
        if (old !== value) onEvict?.(old as V, key);
      }
      entries.set(key, value);
      while (entries.size > max) {
        const [oldest, evicted] = entries.entries().next().value as [K, V];
        entries.delete(oldest);
        onEvict?.(evicted, oldest);
      }
    },
    clear() {
      const all = [...entries];
      entries.clear();
      if (onEvict) for (const [k, v] of all) onEvict(v, k);
    },
    get size() {
      return entries.size;
    },
  };
}
