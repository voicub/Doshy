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
  return data;
}

async function load(initial?: Record<string, string>) {
  vi.resetModules();
  const data = stubStorage(initial);
  const { useSkySettings } = await import('@/features/sky/application/sky-settings.store');
  return { data, useSkySettings };
}

describe('useSkySettings', () => {
  it('starts on the real sky: auto time, weather and wind', async () => {
    const { useSkySettings } = await load();
    expect(useSkySettings.getState()).toMatchObject({
      timeMode: 'auto',
      weatherMode: 'auto',
      windMode: 'auto',
      seasonMode: 'auto',
      holidayMode: 'auto',
      lastPins: null,
    });
  });

  it('setting a wind switches to manual and keeps the other half', async () => {
    const { useSkySettings } = await load();
    useSkySettings.getState().setWind({ windSpeed: 12 });
    expect(useSkySettings.getState()).toMatchObject({
      windMode: 'manual',
      windSpeed: 12,
      windFrom: 270,
    });
    useSkySettings.getState().setWind({ windFrom: 90 });
    expect(useSkySettings.getState()).toMatchObject({
      windMode: 'manual',
      windSpeed: 12,
      windFrom: 90,
    });
  });

  it('stores only the choices, not the setters, under the name saved plans already use', async () => {
    const { data, useSkySettings } = await load();
    useSkySettings.getState().setWeatherMode('storm');
    const saved = JSON.parse(data.get('housey-sky') ?? '{}');
    expect(saved.version).toBe(3);
    expect(saved.state.weatherMode).toBe('storm');
    expect(Object.keys(saved.state)).not.toContain('setWeatherMode');
  });

  it('restores a saved setting and repairs the damaged fields', async () => {
    const stored = JSON.stringify({
      state: { weatherMode: 'snow', timeMode: 'later', windSpeed: 8 },
      version: 3,
    });
    const { useSkySettings } = await load({ 'housey-sky': stored });
    expect(useSkySettings.getState()).toMatchObject({
      weatherMode: 'snow',
      timeMode: 'auto',
      windSpeed: 8,
    });
  });
});
