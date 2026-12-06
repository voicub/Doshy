import { afterEach, describe, expect, it, vi } from 'vitest';
import { HOMES_TYPES } from '@/features/homes/domain/homes.types';
import type { IHomesClient } from '@/features/homes/domain/homes.http.repository.interface';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { makeHome } from '@test/features/homes/domain/home.fixture';
import { FakeHomesClient } from '@test/features/homes/domain/homes.http.repository.fake';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
vi.mock('@/features/plans/application/active-plan.store', async () => {
  const { create } = await import('zustand');
  const reloadPlans = vi.fn(async () => undefined);
  const useActivePlan = create<{ list: { haConnection: string | null }[] | null }>(() => ({
    list: null,
  }));
  return { useActivePlan, reloadPlans };
});

const CABIN = makeHome({ id: 'cabin1', name: 'Cabin' });
const GARAGE = makeHome({ id: 'garage', name: 'Garage' });

/** The plan list the screen shows (only the home each plan names matters here). */
const showPlans = (
  store: { setState: (state: never) => void },
  list: { haConnection: string | null }[] | null,
) => store.setState({ list } as never);

async function load(seed = [CABIN, GARAGE]) {
  vi.resetModules(); // a fresh store per test
  const client = bindFake<IHomesClient>(
    HOMES_TYPES.HomesClient,
    new FakeHomesClient(seed),
  ) as FakeHomesClient;
  const plans = await import('@/features/plans/application/active-plan.store');
  const store = await import('@/features/homes/application/homes.store');
  const { HomesError } = await import('@/features/homes/domain/homes.errors'); // the same module the store was loaded with
  return {
    client,
    HomesError,
    ...store,
    activePlan: plans.useActivePlan,
    reloadPlans: vi.mocked(plans.reloadPlans),
  };
}

describe('useHomes store', () => {
  afterEach(resetFakes);

  describe('a single-home Doshy', () => {
    it('never asks for the list on its own', async () => {
      const { client, activePlan } = await load();
      showPlans(activePlan, [{ haConnection: null }]);
      expect(client.callsTo('list')).toHaveLength(0);
    });

    it('starts with the main home and no extra home', async () => {
      const { useHomes } = await load();
      expect(useHomes.getState()).toMatchObject({
        main: { name: 'Main home' },
        homes: [],
        loaded: false,
        error: null,
      });
    });
  });

  describe('load', () => {
    it('reads the homes in the owner order and says they are loaded', async () => {
      const { useHomes, loadHomes } = await load();
      await loadHomes();
      expect(useHomes.getState()).toMatchObject({ loaded: true, error: null });
      expect(useHomes.getState().homes.map((h) => h.name)).toEqual(['Cabin', 'Garage']);
    });

    it('keeps what it had and says why when the server cannot be reached', async () => {
      const { client, useHomes, loadHomes, HomesError } = await load();
      await loadHomes();
      client.failNext('list', new HomesError(0, 'offline', 'The Doshy server cannot be reached.'));
      await loadHomes();
      expect(useHomes.getState()).toMatchObject({
        loaded: true,
        error: 'The Doshy server cannot be reached.',
      });
      expect(useHomes.getState().homes).toHaveLength(2);
    });

    it('gives a plain sentence for a failure that has none', async () => {
      const { client, useHomes, loadHomes } = await load();
      client.failNext('list', 'boom');
      await loadHomes();
      expect(useHomes.getState().error).toBe('The homes could not be read.');
    });

    it('makes one request for callers that ask together', async () => {
      const { client, loadHomes } = await load();
      const release = client.holdNext('list');
      const first = loadHomes();
      const second = loadHomes();
      release();
      await Promise.all([first, second]);
      expect(client.callsTo('list')).toHaveLength(1);
    });
  });

  describe('when a plan shows an extra home', () => {
    it('fetches the names, once', async () => {
      const { client, activePlan, useHomes } = await load();
      showPlans(activePlan, [{ haConnection: null }, { haConnection: 'cabin1' }]);
      await vi.waitFor(() => expect(useHomes.getState().loaded).toBe(true));
      showPlans(activePlan, [{ haConnection: 'cabin1' }]);
      expect(client.callsTo('list')).toHaveLength(1);
    });
  });

  describe('changes', () => {
    it('refreshes the list and the plans after a home was added', async () => {
      const { client, useHomes, reloadPlans } = await load([]);
      await useHomes.getState().actions.add({ name: 'Cabin', url: 'http://c:8123', token: 't' });
      await useHomes.getState().actions.changed();
      expect(client.callsTo('add')).toHaveLength(1);
      expect(useHomes.getState().homes.map((h) => h.name)).toEqual(['Cabin']);
      expect(reloadPlans).toHaveBeenCalledTimes(1);
    });

    it('removes a home, moving its plans to the main home when asked', async () => {
      const { client, useHomes, homesChanged } = await load();
      await useHomes.getState().actions.remove('garage', true);
      await homesChanged();
      expect(client.callsTo('remove')[0].args).toEqual(['garage', true]);
      expect(useHomes.getState().homes.map((h) => h.id)).toEqual(['cabin1']);
    });

    it('hands the refusal of the server to the form', async () => {
      const { client, useHomes } = await load();
      client.failNext('add', new Error('Another home already has that name.'));
      await expect(
        useHomes.getState().actions.add({ name: 'Cabin', url: 'http://c:8123', token: 't' }),
      ).rejects.toThrow('Another home already has that name.');
    });

    it('passes the result of trying an address through', async () => {
      const { client, useHomes } = await load();
      client.testResult = { ok: false, error: 'Home Assistant refused the token.' };
      await expect(useHomes.getState().actions.test({ id: 'cabin1' })).resolves.toEqual({
        ok: false,
        error: 'Home Assistant refused the token.',
      });
    });
  });

  describe('destroy', () => {
    it('forgets the list and stops watching the plans', async () => {
      const { client, activePlan, useHomes, loadHomes } = await load();
      await loadHomes();
      useHomes.getState().actions.destroy();
      expect(useHomes.getState()).toMatchObject({ homes: [], loaded: false });
      showPlans(activePlan, [{ haConnection: 'cabin1' }]);
      expect(client.callsTo('list')).toHaveLength(1);
    });
  });

  describe('homeName', () => {
    it('names the main home, a known home and one this device has not heard of', async () => {
      const { useHomes, loadHomes, homeName } = await load();
      await loadHomes();
      const s = useHomes.getState();
      expect(homeName(null, s)).toBe('Main home');
      expect(homeName('cabin1', s)).toBe('Cabin');
      expect(homeName('other', s)).toBe('Another home');
    });
  });
});
