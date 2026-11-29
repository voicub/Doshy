import { describe, expect, it, vi } from 'vitest';

/** The database backed storage replaced by a map, with the same `bind` the real one has. */
function stubStorage(initial: Record<string, string> = {}) {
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

async function load(initial?: Record<string, string>) {
  vi.resetModules();
  const data = stubStorage(initial);
  const { useAmbient } = await import('@/features/ambient/application/ambient-settings.store');
  return { data, useAmbient };
}

describe('useAmbient', () => {
  it('starts with smoke on', async () => {
    const { useAmbient } = await load();
    expect(useAmbient.getState().smoke).toBe(true);
  });

  it('saves only the choice, under the name saved settings already use', async () => {
    const { data, useAmbient } = await load();
    useAmbient.getState().setSmoke(false);
    const saved = JSON.parse(data.get('housey-ambient') ?? '{}');
    expect(saved.state).toEqual({ smoke: false });
  });

  it('restores a saved choice', async () => {
    const { useAmbient } = await load({
      'housey-ambient': JSON.stringify({ state: { smoke: false }, version: 0 }),
    });
    expect(useAmbient.getState().smoke).toBe(false);
  });

  it('a hand edited value falls back to the default instead of breaking the scene', async () => {
    const { useAmbient } = await load({
      'housey-ambient': JSON.stringify({ state: { smoke: 'yes' }, version: 0 }),
    });
    expect(useAmbient.getState().smoke).toBe(true);
  });
});
