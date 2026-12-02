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
  const { useOccupancySettings } = await import('@/features/occupancy/application/occupancy.store');
  return { data, useOccupancySettings };
}

describe('useOccupancySettings', () => {
  it('starts with names shown, normal hold and nobody opted out', async () => {
    const { useOccupancySettings } = await load();
    expect(useOccupancySettings.getState()).toMatchObject({
      privacy: 'names',
      hold: 'normal',
      anonymous: [],
    });
  });

  it('opting a person out and back in keeps the others', async () => {
    const { useOccupancySettings } = await load();
    const { setAnonymous } = useOccupancySettings.getState();
    setAnonymous('person.anna', true);
    setAnonymous('person.ben', true);
    setAnonymous('person.anna', true);
    setAnonymous('person.ben', false);
    expect(useOccupancySettings.getState().anonymous).toEqual(['person.anna']);
  });

  it('what was saved comes back, and a damaged saved value falls back to the defaults', async () => {
    const saved = await load();
    saved.useOccupancySettings.getState().setPrivacy('counts');
    saved.useOccupancySettings.getState().setHold('long');
    const raw = [...saved.data.values()][0];
    const again = await load({ 'housey-occupancy': raw });
    await again.useOccupancySettings.persist.rehydrate();
    expect(again.useOccupancySettings.getState()).toMatchObject({
      privacy: 'counts',
      hold: 'long',
    });
    const broken = await load({
      'housey-occupancy': '{"state":{"privacy":7,"anonymous":"x"},"version":1}',
    });
    await broken.useOccupancySettings.persist.rehydrate();
    expect(broken.useOccupancySettings.getState()).toMatchObject({
      privacy: 'names',
      anonymous: [],
    });
  });
});
