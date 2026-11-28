import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeMapRepository } from '@test/features/map/domain/map.repository.fake';
import { makePersonRow } from '@test/features/map/domain/map-zones.fixture';
import { MAP_TYPES } from '@/features/map/domain/map.types';
import type { IMapRepository } from '@/features/map/domain/map.repository.interface';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
vi.mock('@/features/plans/application/plans.store', () => ({
  useStore: { getState: () => ({ refreshStates: async () => undefined }) },
}));

const PHONE = { latitude: 48.1, longitude: 11.5, accuracy: 20 };

async function load() {
  vi.resetModules();
  const repo = bindFake<IMapRepository>(
    MAP_TYPES.MapRepository,
    new FakeMapRepository({ persons: [makePersonRow()] }),
  ) as FakeMapRepository;
  const { useMapUi } = await import('@/features/map/application/map.store');
  const { MapNavigator } = await import('@/features/map/application/map-navigator.service');
  return { repo, ui: useMapUi, navigator: new MapNavigator() };
}

describe('MapNavigator', () => {
  beforeEach(() => {
    resetFakes();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('open shows the Map screen', async () => {
    const { ui, navigator } = await load();
    navigator.open();
    expect(ui.getState().open).toBe(true);
  });

  it('waits for the first data, then selects the person and flies to their phone', async () => {
    const { repo, ui, navigator } = await load();
    const release = repo.holdNext('readZones');
    const reading = ui.getState().actions.init();
    navigator.openAtPerson({ entity: 'person.ann', gps: PHONE });
    expect(ui.getState()).toMatchObject({ open: true, sel: null, flyTo: null }); // the map would fit "everything" over an early flight
    release();
    await reading;
    expect(ui.getState().sel).toEqual({ kind: 'person', id: 'person.ann' });
    expect(ui.getState().flyTo).toMatchObject({ latitude: 48.1, longitude: 11.5, radius: 20 });
  });

  it('goes at once when the first data is already there, with a 150 m view when the phone gives no accuracy', async () => {
    const { ui, navigator } = await load();
    await ui.getState().actions.init();
    navigator.openAtPerson({
      entity: 'person.ann',
      gps: { latitude: 1, longitude: 2, accuracy: null },
    });
    expect(ui.getState().sel).toEqual({ kind: 'person', id: 'person.ann' });
    expect(ui.getState().flyTo).toMatchObject({ latitude: 1, longitude: 2, radius: 150 });
  });

  it('only selects when the person has no position', async () => {
    const { ui, navigator } = await load();
    await ui.getState().actions.init();
    navigator.openAtPerson({ entity: 'person.ann', gps: null });
    expect(ui.getState()).toMatchObject({ sel: { kind: 'person', id: 'person.ann' }, flyTo: null });
  });

  it('stops waiting after 10 seconds', async () => {
    const { repo, ui, navigator } = await load();
    const release = repo.holdNext('readZones');
    const reading = ui.getState().actions.init();
    navigator.openAtPerson({ entity: 'person.ann', gps: PHONE });
    vi.advanceTimersByTime(10_000);
    release();
    await reading;
    expect(ui.getState().sel).toBeNull();
  });
});
