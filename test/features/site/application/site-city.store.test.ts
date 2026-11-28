import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import {
  poll,
  reset,
  setSite,
  type PlanHarnessStore,
} from '@test/features/site/application/site-plan.harness';
import { sitePlanSettings } from '@test/features/site/domain/site-data.fixture';
import { FakeSiteCityClient } from '@test/features/site/domain/site-city.http.repository.fake';
import type { ISiteCityClient } from '@/features/site/domain/site-city.http.repository.interface';
import { SITE_TYPES } from '@/features/site/domain/site.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
vi.mock(
  '@/features/plans/application/plans.store',
  async () => await import('@test/features/site/application/site-plan.harness'),
);

const CITY = { tiles: 3 as const, terrain: false, roads: true };
const vectiler = () => sitePlanSettings({ buildingsFrom: 'city', city: CITY });
const imported = () =>
  sitePlanSettings({
    buildingsFrom: 'city',
    city: { ...CITY, file: { id: 'city-a', name: 'a.obj', z: 16, x: 34000, y: 22000 } },
  });

async function load() {
  vi.resetModules();
  const client = bindFake<ISiteCityClient>(
    SITE_TYPES.CityClient,
    new FakeSiteCityClient(),
  ) as FakeSiteCityClient;
  const plans = (await import('@/features/plans/application/plans.store'))
    .useStore as unknown as PlanHarnessStore;
  reset(plans);
  const { useCityState } = await import('@/features/site/application/site-city.store');
  return {
    client,
    plans,
    state: () => useCityState.getState(),
    actions: () => useCityState.getState().actions,
  };
}
const flush = () => vi.advanceTimersByTimeAsync(0);

describe('city store', () => {
  beforeEach(() => {
    resetFakes();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('requests nothing while the surroundings are off or OpenStreetMap is the building source', async () => {
    const { client, plans, state, actions } = await load();
    setSite(plans, sitePlanSettings({ enabled: false, buildingsFrom: 'city', city: CITY }));
    actions().init();
    await flush();
    setSite(plans, sitePlanSettings());
    await flush();
    expect(state().status).toBe('off');
    expect(client.calls).toHaveLength(0);
  });

  it('loads a Vectiler run from the server route for the home and hands over the parsed model', async () => {
    const { client, plans, state, actions } = await load();
    const release = client.holdNext('load');
    setSite(plans, vectiler());
    actions().init();
    await flush();
    expect(state().status).toBe('loading');
    release();
    await flush();
    const [want, fresh] = client.callsTo('load')[0].args as [
      { from: string; url: string; key: string },
      boolean,
    ];
    expect(want).toMatchObject({
      from: 'vectiler',
      url: '/api/site/city?lat=48.1&lon=11.5&tiles=3&terrain=0&roads=1',
    });
    expect(fresh).toBe(false);
    expect(state()).toMatchObject({
      status: 'ready',
      error: undefined,
      loaded: { key: want.key, from: 'vectiler', z: 16, origin: { x: 1, y: 2 } },
    });
  });

  it('loads an imported file by its id instead of asking the server for a run', async () => {
    const { client, plans, state, actions } = await load();
    setSite(plans, imported());
    actions().init();
    await flush();
    const [want] = client.callsTo('load')[0].args as [{ from: string; file: { id: string } }];
    expect(want).toMatchObject({ from: 'file', file: { id: 'city-a' } });
    expect(state()).toMatchObject({
      status: 'ready',
      loaded: { key: 'file:city-a', from: 'file', terrain: true },
    });
  });

  it('does not load again for a poll, and loads the new model when a setting changes', async () => {
    const { client, plans, actions } = await load();
    setSite(plans, vectiler());
    actions().init();
    await flush();
    poll(plans);
    await flush();
    expect(client.callsTo('load')).toHaveLength(1);
    setSite(plans, sitePlanSettings({ buildingsFrom: 'city', city: { ...CITY, tiles: 5 } }));
    await flush();
    expect(client.callsTo('load')).toHaveLength(2);
  });

  it('shows the sentence of a failed load and does not try again until a setting changes or Refresh is pressed', async () => {
    const { client, plans, state, actions } = await load();
    client.failNext('load', new Error('The city model could not be made.'));
    setSite(plans, vectiler());
    actions().init();
    await flush();
    expect(state()).toMatchObject({
      status: 'error',
      error: 'The city model could not be made.',
      loaded: undefined,
    });
    poll(plans);
    await flush();
    expect(client.callsTo('load')).toHaveLength(1);
    await state().refresh();
    expect(state().status).toBe('ready');
    expect(client.callsTo('load').map((c) => c.args[1])).toEqual([false, true]);
  });

  it('turns a timeout and an unreachable server into plain words', async () => {
    const a = await load();
    a.client.failNext('load', new DOMException('slow', 'TimeoutError'));
    setSite(a.plans, vectiler());
    a.actions().init();
    await flush();
    expect(a.state().error).toBe('Making the city model took too long. Try again in a minute.');
    const b = await load();
    b.client.failNext('load', new TypeError('Failed to fetch'));
    setSite(b.plans, vectiler());
    b.actions().init();
    await flush();
    expect(b.state().error).toBe('The dashboard server could not be reached.');
  });

  it('goes back to off, forgetting the model, when the city model is no longer chosen', async () => {
    const { plans, state, actions } = await load();
    setSite(plans, vectiler());
    actions().init();
    await flush();
    expect(state().status).toBe('ready');
    setSite(plans, sitePlanSettings());
    await flush();
    expect(state()).toMatchObject({ status: 'off', loaded: undefined, stats: undefined });
  });

  it('ignores an answer that arrives after another model was asked for', async () => {
    const { client, plans, state, actions } = await load();
    const release = client.holdNext('load');
    setSite(plans, vectiler());
    actions().init();
    await flush();
    setSite(plans, imported());
    await flush();
    release();
    await flush();
    expect(state().loaded?.key).toBe('file:city-a');
  });

  it('imports a file through the client and gives back the stored file', async () => {
    const { client, actions } = await load();
    const file = new File(['v 0 0 0'], 'a.obj');
    const stored = await actions().importFile(file, { z: 16 });
    expect(stored).toEqual({ id: 'city-1', name: 'a.obj', z: 16 });
    expect(client.imported).toEqual([stored]);
  });

  it('stops listening after destroy', async () => {
    const { client, plans, actions } = await load();
    actions().init();
    actions().destroy();
    setSite(plans, vectiler());
    await flush();
    expect(client.calls).toHaveLength(0);
  });
});
