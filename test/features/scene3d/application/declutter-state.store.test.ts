import { describe, expect, it, vi } from 'vitest';

/** The database backed storage replaced by a map, with the same `bind` the real one has. */
function stubStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const bound: (() => void)[] = [];
  vi.doMock('@/core/services/db/db-storage.utils', () => ({
    dbStorage: () => ({
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      bind: (fn: () => void) => void bound.push(fn),
    }),
  }));
  return { data, bound };
}

async function load(initial?: Record<string, string>) {
  vi.resetModules();
  const storage = stubStorage(initial);
  const { useDeclutter } = await import('@/features/scene3d/application/declutter-state.store');
  return { ...storage, useDeclutter };
}

describe('useDeclutter', () => {
  it("starts on: labels keep out of each other's way", async () => {
    const { useDeclutter } = await load();
    expect(useDeclutter.getState().on).toBe(true);
  });

  it('flips with set and keeps the choice in storage under its own name', async () => {
    const { useDeclutter, data } = await load();
    useDeclutter.getState().set(false);
    expect(useDeclutter.getState().on).toBe(false);
    expect(JSON.parse(data.get('housey-declutter') ?? '{}').state).toEqual({ on: false });
  });

  it('restores the stored choice', async () => {
    const { useDeclutter } = await load({
      'housey-declutter': JSON.stringify({ state: { on: false }, version: 0 }),
    });
    expect(useDeclutter.getState().on).toBe(false);
  });

  it('rehydrates when the storage reports new data from another device', async () => {
    const { useDeclutter, data, bound } = await load();
    expect(bound).toHaveLength(1);
    data.set('housey-declutter', JSON.stringify({ state: { on: false }, version: 0 }));
    bound[0]();
    await vi.waitFor(() => expect(useDeclutter.getState().on).toBe(false));
  });
});
