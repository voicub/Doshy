import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADVISOR_TYPES } from '@/features/advisor/domain/advisor.types';
import type { IAdvisorRepository } from '@/features/advisor/domain/advisor.repository.interface';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { PLAN, STATES } from '@test/features/scenes/domain/scene.fixture';
import { STAMP, makeWireData } from '@test/features/advisor/domain/advisor-data.fixture';
import { makeSettings } from '@test/features/advisor/domain/advisor-settings.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const world = vi.hoisted(() => ({
  plan: null as unknown,
  states: {} as unknown,
  homeListeners: [] as (() => void)[],
}));
vi.mock('@/features/plans/application/plans.store', () => ({
  useStore: { getState: () => ({ plan: world.plan, states: world.states }) },
}));
vi.mock('@/features/site/application/site.store', () => ({
  useSiteState: { getState: () => ({ data: undefined }) },
}));
vi.mock('@/features/appliances/application/use-pressure', () => ({
  usePressure: { getState: () => ({ tendency: undefined }) },
}));
vi.mock('@/core/services/home-assistant/ha-home.utils', () => ({
  onHomeChange: (listener: () => void) => {
    world.homeListeners.push(listener);
    return () => undefined;
  },
}));

async function load() {
  vi.resetModules();
  world.homeListeners.length = 0;
  world.plan = PLAN;
  world.states = STATES;
  const { FakeAdvisorRepository } =
    await import('@test/features/advisor/domain/advisor.repository.fake');
  const repo = bindFake<IAdvisorRepository>(
    ADVISOR_TYPES.Repository,
    new FakeAdvisorRepository(),
  ) as InstanceType<typeof FakeAdvisorRepository>;
  const { useAdvisor } = await import('@/features/advisor/application/advisor.store');
  return { repo, useAdvisor, homeChanged: () => world.homeListeners.forEach((l) => l()) };
}

describe('useAdvisor', () => {
  beforeEach(() => {
    resetFakes();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(STAMP);
  });

  it('starts unloaded with the default settings', async () => {
    const { useAdvisor } = await load();
    expect(useAdvisor.getState()).toMatchObject({
      loaded: false,
      tokenSaved: false,
      result: null,
      busy: false,
      error: null,
    });
  });

  describe('loadSettings', () => {
    it('shows the settings and whether a token is saved', async () => {
      const { repo, useAdvisor } = await load();
      repo.reply = { settings: makeSettings({ currency: 'USD' }), tokenSaved: true };
      await useAdvisor.getState().loadSettings();
      expect(useAdvisor.getState()).toMatchObject({ loaded: true, tokenSaved: true, error: null });
      expect(useAdvisor.getState().settings.currency).toBe('USD');
    });

    it('shows the error and stays unloaded when the settings cannot be read', async () => {
      const { repo, useAdvisor } = await load();
      repo.failNext('loadSettings', new Error('offline'));
      await useAdvisor.getState().loadSettings();
      expect(useAdvisor.getState()).toMatchObject({ loaded: false, error: 'offline' });
    });

    it('drops an answer that arrives after the home changed', async () => {
      const { repo, useAdvisor, homeChanged } = await load();
      const release = repo.holdNext('loadSettings');
      const pending = useAdvisor.getState().loadSettings();
      homeChanged();
      repo.reply = { settings: makeSettings({ currency: 'GBP' }), tokenSaved: true };
      release();
      await pending;
      await vi.waitFor(() => expect(useAdvisor.getState().loaded).toBe(true));
      expect(useAdvisor.getState().tokenSaved).toBe(true);
      expect(repo.callsTo('loadSettings')).toHaveLength(2);
    });
  });

  describe('saveSettings', () => {
    it('sends the token change, takes the answer and clears the old result', async () => {
      const { repo, useAdvisor } = await load();
      useAdvisor.setState({ result: { advice: [], notes: ['old'] }, updatedAt: 1 });
      await useAdvisor.getState().saveSettings(makeSettings({ currency: 'CHF' }), 'abcdefgh-1234');
      expect(repo.callsTo('saveSettings')[0]?.args.slice(1)).toEqual(['abcdefgh-1234', undefined]);
      expect(useAdvisor.getState()).toMatchObject({
        loaded: true,
        tokenSaved: true,
        result: null,
        updatedAt: null,
        busy: false,
        error: null,
      });
      expect(useAdvisor.getState().settings.currency).toBe('CHF');
    });

    it('rejects with the repository error and keeps what is shown', async () => {
      const { repo, useAdvisor } = await load();
      repo.failNext('saveSettings', new Error('refused'));
      await expect(
        useAdvisor.getState().saveSettings(makeSettings(), 'abcdefgh-1234'),
      ).rejects.toThrow('refused');
      expect(useAdvisor.getState().loaded).toBe(false);
    });

    it('ignores the answer when the home changed meanwhile', async () => {
      const { repo, useAdvisor, homeChanged } = await load();
      const release = repo.holdNext('saveSettings');
      const pending = useAdvisor.getState().saveSettings(makeSettings({ currency: 'CHF' }));
      homeChanged();
      release();
      await pending;
      expect(useAdvisor.getState().settings.currency).not.toBe('CHF');
    });
  });

  describe('refresh', () => {
    it('reads the settings first, then the data without a place, and shows server notes before the advice notes', async () => {
      const { repo, useAdvisor } = await load();
      repo.data = makeWireData({ notes: ['server note'], updatedAt: 42 });
      await useAdvisor.getState().refresh();
      expect(repo.calls.map((c) => c.method)).toEqual(['loadSettings', 'loadData']);
      expect(repo.callsTo('loadData')[0]?.args[0]).toBeUndefined();
      const state = useAdvisor.getState();
      expect(state).toMatchObject({ busy: false, error: null, updatedAt: 42 });
      expect(state.result?.notes[0]).toBe('server note');
    });

    it('stamps the result with now when the server gave no time', async () => {
      const { useAdvisor } = await load();
      await useAdvisor.getState().refresh();
      expect(useAdvisor.getState().updatedAt).toBe(STAMP);
    });

    it('sends the place of the plan surroundings when they are on', async () => {
      const { repo, useAdvisor } = await load();
      world.plan = { ...PLAN, site: { enabled: true, source: 'manual', lat: 52, lon: 13 } };
      await useAdvisor.getState().refresh();
      expect(repo.callsTo('loadData')[0]?.args[0]).toEqual({ lat: 52, lon: 13 });
    });

    it('does not reread settings that are loaded', async () => {
      const { repo, useAdvisor } = await load();
      await useAdvisor.getState().refresh();
      await useAdvisor.getState().refresh();
      expect(repo.callsTo('loadSettings')).toHaveLength(1);
      expect(repo.callsTo('loadData')).toHaveLength(2);
    });

    it('says the settings could not be read when they cannot be, and asks for no data', async () => {
      const { repo, useAdvisor } = await load();
      repo.failNext('loadSettings', new Error('offline'));
      await useAdvisor.getState().refresh();
      expect(useAdvisor.getState()).toMatchObject({
        busy: false,
        error: 'Advisor settings could not be read. Try again when the server is reachable.',
      });
      expect(repo.callsTo('loadData')).toEqual([]);
    });

    it('shows the error of the data request, keeps the last result and stops being busy', async () => {
      const { repo, useAdvisor } = await load();
      await useAdvisor.getState().refresh();
      const before = useAdvisor.getState().result;
      repo.failNext(
        'loadData',
        new Error('The advisor could not reach its data. Your last result is still shown.'),
      );
      await useAdvisor.getState().refresh();
      expect(useAdvisor.getState()).toMatchObject({
        busy: false,
        error: 'The advisor could not reach its data. Your last result is still shown.',
      });
      expect(useAdvisor.getState().result).toBe(before);
    });

    it('ignores a refresh while one is running', async () => {
      const { repo, useAdvisor } = await load();
      await useAdvisor.getState().loadSettings();
      const release = repo.holdNext('loadData');
      const first = useAdvisor.getState().refresh();
      await vi.waitFor(() => expect(useAdvisor.getState().busy).toBe(true));
      await useAdvisor.getState().refresh();
      release();
      await first;
      expect(repo.callsTo('loadData')).toHaveLength(1);
    });

    it('aborts the request and shows nothing when the home changes', async () => {
      const { repo, useAdvisor, homeChanged } = await load();
      await useAdvisor.getState().loadSettings();
      const release = repo.holdNext('loadData');
      const pending = useAdvisor.getState().refresh();
      await vi.waitFor(() => expect(repo.callsTo('loadData')).toHaveLength(1));
      const signal = repo.callsTo('loadData')[0]?.args[1] as AbortSignal;
      homeChanged();
      expect(signal.aborted).toBe(true);
      expect(useAdvisor.getState()).toMatchObject({ busy: false, loaded: false, result: null });
      release();
      await pending;
      expect(useAdvisor.getState()).toMatchObject({ result: null, error: null, busy: false });
    });

    it('drops the answer when the plan changed while it was read', async () => {
      const { repo, useAdvisor } = await load();
      await useAdvisor.getState().loadSettings();
      const release = repo.holdNext('loadData');
      const pending = useAdvisor.getState().refresh();
      await vi.waitFor(() => expect(repo.callsTo('loadData')).toHaveLength(1));
      world.plan = { ...PLAN };
      release();
      await pending;
      expect(useAdvisor.getState().result).toBeNull();
      expect(useAdvisor.getState().busy).toBe(false);
    });

    it('saving settings during a refresh aborts it and clears its result', async () => {
      const { repo, useAdvisor } = await load();
      await useAdvisor.getState().loadSettings();
      const release = repo.holdNext('loadData');
      const pending = useAdvisor.getState().refresh();
      await vi.waitFor(() => expect(repo.callsTo('loadData')).toHaveLength(1));
      await useAdvisor.getState().saveSettings(makeSettings());
      release();
      await pending;
      expect(useAdvisor.getState()).toMatchObject({ result: null, busy: false, error: null });
    });
  });

  it('reloads the settings of the new home after a home change', async () => {
    const { repo, useAdvisor, homeChanged } = await load();
    await useAdvisor.getState().refresh();
    homeChanged();
    expect(useAdvisor.getState()).toMatchObject({ loaded: false, result: null, updatedAt: null });
    await vi.waitFor(() => expect(repo.callsTo('loadSettings')).toHaveLength(2));
  });
});
