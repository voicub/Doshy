import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { FakeHaAreasClient } from '@test/features/devices/data/ha-areas.http.repository.fake';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IHaAreasClient } from '@/features/devices/domain/ha-areas.http.repository.interface';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const KITCHEN = [{ id: 'kitchen', name: 'Kitchen' }];
let scope: FakeHomeScope;

async function load() {
  vi.resetModules();
  // the home module is reloaded too: the scope is bound to the copy the store will import
  (await import('@/core/services/home-assistant/ha-home.utils')).bindHomeScope(scope);
  const client = bindFake<IHaAreasClient & FakeHaAreasClient>(
    DEVICES_TYPES.AreasClient,
    new FakeHaAreasClient(KITCHEN, { 'light.a': 'kitchen' }),
  );
  return { client, ...(await import('@/features/devices/application/ha-areas.store')) };
}

beforeEach(() => {
  scope = new FakeHomeScope(null);
});
afterEach(() => {
  resetFakes();
});

describe('useAreas', () => {
  it('fetches once and keeps the answer', async () => {
    const { client, useAreas } = await load();
    await Promise.all([useAreas.getState().load(), useAreas.getState().load()]);
    await useAreas.getState().load();
    expect(client.callsTo('fetch')).toHaveLength(1);
    expect(useAreas.getState()).toMatchObject({
      areas: KITCHEN,
      entityArea: { 'light.a': 'kitchen' },
      loaded: true,
      error: null,
    });
  });

  it('keeps the error after a failure and retries on the next call', async () => {
    const { client, useAreas } = await load();
    client.failNext('fetch', new Error('HTTP 500'));
    await useAreas.getState().load();
    expect(useAreas.getState()).toMatchObject({ loaded: false, error: 'HTTP 500' });
    await useAreas.getState().load();
    expect(useAreas.getState()).toMatchObject({ loaded: true, error: null, areas: KITCHEN });
  });

  it('drops an answer of the previous home and loads the new home', async () => {
    const { client, useAreas } = await load();
    const release = client.holdNext('fetch');
    const old = useAreas.getState().load();
    client.set([{ id: 'attic', name: 'Attic' }]);
    scope.switchTo('other');
    await vi.waitFor(() =>
      expect(useAreas.getState().areas).toEqual([{ id: 'attic', name: 'Attic' }]),
    );
    release();
    await old;
    expect(useAreas.getState()).toMatchObject({
      areas: [{ id: 'attic', name: 'Attic' }],
      loaded: true,
    });
    expect(client.callsTo('fetch')).toHaveLength(2);
  });
});
