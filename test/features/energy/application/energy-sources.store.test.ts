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
  const { useEnergy } = await import('@/features/energy/application/energy-sources.store');
  return { ...storage, useEnergy };
}

describe('useEnergy', () => {
  it('starts with no sensors and the default currency', async () => {
    const { useEnergy } = await load();
    expect(useEnergy.getState().sources).toEqual({ currency: 'EUR' });
  });

  it('patching sets a sensor, clears one with undefined and drops what is not a sensor id', async () => {
    const { useEnergy } = await load();
    useEnergy.getState().patch({ solar: 'sensor.pv', grid: 'sensor.grid' });
    useEnergy.getState().patch({ grid: undefined, battery: 'not an id' });
    expect(useEnergy.getState().sources).toEqual({ currency: 'EUR', solar: 'sensor.pv' });
  });

  it('replacing validates like a stored value', async () => {
    const { useEnergy } = await load();
    useEnergy.getState().replace({ currency: '  USD ', ev: 'sensor.wallbox', fixedPrice: -3 });
    expect(useEnergy.getState().sources).toEqual({ currency: 'USD', ev: 'sensor.wallbox' });
  });

  it('stores only the sources under the setting name saved homes already use', async () => {
    const { data, useEnergy } = await load();
    useEnergy.getState().patch({ solar: 'sensor.pv' });
    const saved = JSON.parse(data.get('housey-energy') ?? '{}');
    expect(saved.state).toEqual({ sources: { currency: 'EUR', solar: 'sensor.pv' } });
  });

  it('repairs a stale or hand edited stored value when it loads, and reloads when the server copy arrives', async () => {
    const stored = JSON.stringify({
      state: { sources: { currency: 'EUR', solar: 'sensor.ok', grid: '<script>' }, patch: 'x' },
      version: 0,
    });
    const { useEnergy, bound } = await load({ 'housey-energy': stored });
    expect(useEnergy.getState().sources).toEqual({ currency: 'EUR', solar: 'sensor.ok' });
    expect(bound).toHaveLength(1);
    expect(typeof useEnergy.getState().patch).toBe('function');
  });
});
