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
  const { useHealthSettings } = await import('@/features/health/application/health.store');
  return { data, useHealthSettings };
}

describe('useHealthSettings', () => {
  it('starts automatic, metric, glyphs on and nobody opted out', async () => {
    const { useHealthSettings } = await load();
    expect(useHealthSettings.getState()).toMatchObject({
      hideValues: null,
      units: 'metric',
      activityGlyphs: true,
      people: {},
      overrides: {},
    });
  });

  it('goals are kept per person in base units, bounded, and removable', async () => {
    const { useHealthSettings } = await load();
    const s = useHealthSettings.getState();
    s.setGoal('person.a', 'steps', 6000);
    s.setGoal('person.a', 'steps', 5_000_000);
    expect(useHealthSettings.getState().people['person.a'].goals.steps).toBe(100_000);
    useHealthSettings.getState().setGoal('person.a', 'steps', null);
    useHealthSettings.getState().setGoal('person.a', 'heart_rate', 70); // no goal for a reading
    expect(useHealthSettings.getState().people['person.a'].goals).toEqual({});
  });

  it('a person opts out and back in; the others are untouched', async () => {
    const { useHealthSettings } = await load();
    useHealthSettings.getState().setShow('person.a', false);
    useHealthSettings.getState().setShow('person.b', true);
    expect(useHealthSettings.getState().people['person.a'].show).toBe(false);
    useHealthSettings.getState().setShow('person.a', true);
    expect(useHealthSettings.getState().people['person.a'].show).toBe(true);
    expect(useHealthSettings.getState().people['person.b'].show).toBe(true);
  });

  it('overrides: an entity, nothing, and back to automatic', async () => {
    const { useHealthSettings } = await load();
    const set = (e: string | null | undefined) =>
      useHealthSettings.getState().setOverride('person.a', 'weight', e);
    set('sensor.scale');
    expect(useHealthSettings.getState().overrides).toEqual({
      'person.a': { weight: 'sensor.scale' },
    });
    set(null);
    expect(useHealthSettings.getState().overrides['person.a'].weight).toBeNull();
    set(undefined);
    expect(useHealthSettings.getState().overrides).toEqual({});
  });

  it('the highest heart rate is bounded; resetting a person forgets the mapping, goals and opt-out', async () => {
    const { useHealthSettings } = await load();
    useHealthSettings.getState().setMaxHr('person.a', 185);
    expect(useHealthSettings.getState().people['person.a'].maxHr).toBe(185);
    useHealthSettings.getState().setMaxHr('person.a', 20);
    expect(useHealthSettings.getState().people['person.a'].maxHr).toBeUndefined();
    useHealthSettings.getState().setOverride('person.a', 'steps', 'sensor.x');
    useHealthSettings.getState().resetPerson('person.a');
    expect(useHealthSettings.getState().people).toEqual({});
    expect(useHealthSettings.getState().overrides).toEqual({});
  });

  it('what was saved comes back and holds no health value; a damaged value falls back to the defaults', async () => {
    const saved = await load();
    saved.useHealthSettings.getState().setHideValues(true);
    saved.useHealthSettings.getState().setUnits('imperial');
    saved.useHealthSettings.getState().setGoal('person.a', 'steps', 9000);
    const raw = [...saved.data.values()][0];
    expect(Object.keys(JSON.parse(raw).state).sort()).toEqual([
      'activityGlyphs',
      'hideValues',
      'overrides',
      'people',
      'units',
    ]);
    const again = await load({ 'housey-health': raw });
    await again.useHealthSettings.persist.rehydrate();
    expect(again.useHealthSettings.getState()).toMatchObject({
      hideValues: true,
      units: 'imperial',
    });
    expect(again.useHealthSettings.getState().people['person.a'].goals.steps).toBe(9000);
    const broken = await load({
      'housey-health': '{"state":{"hideValues":"yes","units":7,"people":"x"},"version":1}',
    });
    await broken.useHealthSettings.persist.rehydrate();
    expect(broken.useHealthSettings.getState()).toMatchObject({
      hideValues: null,
      units: 'metric',
      people: {},
    });
  });
});
