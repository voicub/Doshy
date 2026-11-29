import { vi } from 'vitest';

/**
 * The database backed zustand storage (`dbStorage`) replaced by a map with the same `bind` the real one has. Call it before importing a persisted store
 * (after `vi.resetModules()`); every store that persists through `dbStorage` then reads and writes the returned map by its name.
 */
export function stubDbStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  vi.doMock('@/core/services/db/db-storage.utils', () => ({
    dbStorage: () => ({
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      bind: () => undefined,
    }),
  }));
  return data;
}
