import { describe, expect, it, vi } from 'vitest';

type HomeListener = (id: string | null) => void;

/** The database backed storage replaced by a map, and the home on screen replaced by a variable the test can change. */
function stub(initial: Record<string, string> = {}, home: string | null = null) {
  const data = new Map(Object.entries(initial));
  const bound: (() => void)[] = [];
  const listeners: HomeListener[] = [];
  vi.doMock('@/core/services/db/db-storage.utils', () => ({
    dbStorage: () => ({
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      bind: (fn: () => void) => void bound.push(fn),
    }),
  }));
  vi.doMock('@/core/services/home-assistant/ha-home.utils', () => ({
    currentHome: () => home,
    onHomeChange: (fn: HomeListener) => void listeners.push(fn),
  }));
  return { data, bound, switchTo: (id: string | null) => listeners.forEach((fn) => fn(id)) };
}

async function load(initial?: Record<string, string>, home: string | null = null) {
  vi.resetModules();
  const env = stub(initial, home);
  const { usePressurePrefs } =
    await import('@/features/appliances/application/pressure-prefs.store');
  return { ...env, usePressurePrefs };
}

const saved = (data: Map<string, string>) => JSON.parse(data.get('housey-pressure') ?? '{}').state;

describe('usePressurePrefs', () => {
  it('starts with no chosen barometer, no correction and no alerts', async () => {
    const { usePressurePrefs } = await load();
    expect(usePressurePrefs.getState()).toMatchObject({
      entity: null,
      correct: false,
      altitudeM: null,
      alerts: false,
    });
  });

  it('validates what is set: a bad entity and an impossible altitude fall back to none', async () => {
    const { usePressurePrefs } = await load();
    usePressurePrefs.getState().set({ entity: 'not an id', altitudeM: 90_000, correct: true });
    expect(usePressurePrefs.getState()).toMatchObject({
      entity: null,
      altitudeM: null,
      correct: true,
    });
    usePressurePrefs.getState().set({ entity: 'sensor.baro', altitudeM: 120.4 });
    expect(usePressurePrefs.getState()).toMatchObject({ entity: 'sensor.baro', altitudeM: 120 });
  });

  it('keeps the choices of the home on screen under its id, in the name saved settings already use', async () => {
    const { usePressurePrefs, data } = await load({}, 'abc123');
    usePressurePrefs.getState().set({ entity: 'sensor.baro', alerts: true });
    expect(saved(data).homes.abc123).toEqual({
      entity: 'sensor.baro',
      correct: false,
      altitudeM: null,
      alerts: true,
    });
    expect(Object.keys(saved(data))).toEqual(['homes']);
  });

  it('shows the new home its own choices (the defaults when it has none) and keeps the old home own', async () => {
    const { usePressurePrefs, switchTo } = await load();
    usePressurePrefs.getState().set({ entity: 'sensor.main_baro' });
    switchTo('holiday');
    expect(usePressurePrefs.getState().entity).toBeNull();
    usePressurePrefs.getState().set({ entity: 'sensor.holiday_baro' });
    switchTo(null);
    expect(usePressurePrefs.getState().entity).toBe('sensor.main_baro');
    switchTo('holiday');
    expect(usePressurePrefs.getState().entity).toBe('sensor.holiday_baro');
  });

  it('reads settings saved before homes existed as the main home choices', async () => {
    const legacy = JSON.stringify({
      state: { entity: 'sensor.old_baro', correct: true, altitudeM: 300, alerts: false },
      version: 0,
    });
    const { usePressurePrefs } = await load({ 'housey-pressure': legacy });
    await usePressurePrefs.persist.rehydrate();
    expect(usePressurePrefs.getState()).toMatchObject({
      entity: 'sensor.old_baro',
      correct: true,
      altitudeM: 300,
    });
  });

  it('does not trust a hand edited value', async () => {
    const hostile = JSON.stringify({
      state: {
        homes: { main: { entity: 'DROP TABLE', correct: 'yes', altitudeM: 1e9, alerts: 1 } },
      },
      version: 0,
    });
    const { usePressurePrefs } = await load({ 'housey-pressure': hostile });
    await usePressurePrefs.persist.rehydrate();
    expect(usePressurePrefs.getState()).toMatchObject({
      entity: null,
      correct: false,
      altitudeM: null,
      alerts: false,
    });
  });
});
