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
  const { useMeasureSettings } =
    await import('@/features/measure/application/measure-settings.store');
  return { data, useMeasureSettings };
}

describe('useMeasureSettings', () => {
  it('starts with both labels off and the default walkway', async () => {
    const { useMeasureSettings } = await load();
    expect(useMeasureSettings.getState()).toMatchObject({
      wallLengths: false,
      roomAreas: false,
      walkway: 0.8,
    });
  });

  it('stores only the choices under the name saved settings already use', async () => {
    const { data, useMeasureSettings } = await load();
    useMeasureSettings.getState().patch({ wallLengths: true, walkway: 0.6 });
    const saved = JSON.parse(data.get('housey-measure') ?? '{}');
    expect(saved.state).toEqual({ wallLengths: true, roomAreas: false, walkway: 0.6 });
  });

  it('restores what was saved and repairs a hand-edited walkway', async () => {
    const stored = JSON.stringify({
      state: { roomAreas: true, walkway: 40, wallLengths: 'x' },
      version: 0,
    });
    const { useMeasureSettings } = await load({ 'housey-measure': stored });
    expect(useMeasureSettings.getState()).toMatchObject({
      roomAreas: true,
      wallLengths: false,
      walkway: 0.8,
    });
  });
});
