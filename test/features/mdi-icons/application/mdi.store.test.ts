import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MDI_TYPES } from '@/features/mdi-icons/domain/mdi-icons.types';
import type { IMdiCacheRepository } from '@/features/mdi-icons/domain/mdi-cache.repository.interface';
import type { IMdiClient } from '@/features/mdi-icons/domain/mdi.http.repository.interface';
import { cacheWith, EMPTY_CACHE } from '@/features/mdi-icons/domain/mdi.utils';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeMdiCacheRepository } from '@test/features/mdi-icons/domain/mdi-cache.repository.fake';
import { makeMdiIcon } from '@test/features/mdi-icons/domain/mdi-icon.fixture';
import { FakeMdiClient } from '@test/features/mdi-icons/domain/mdi.http.repository.fake';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const BATCH_DELAY_MS = 40;
const LAMP = makeMdiIcon();

class MemoryStorage {
  private readonly data = new Map<string, string>();
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, v);
  removeItem = (k: string) => void this.data.delete(k);
}

async function load(saved = EMPTY_CACHE) {
  vi.resetModules(); // a fresh store per test
  const client = bindFake<IMdiClient>(MDI_TYPES.Client, new FakeMdiClient()) as FakeMdiClient;
  const cache = bindFake<IMdiCacheRepository>(
    MDI_TYPES.Cache,
    new FakeMdiCacheRepository(saved),
  ) as FakeMdiCacheRepository;
  return { client, cache, ...(await import('@/features/mdi-icons/application/mdi.store')) };
}

/** The batching loader waits a moment so icons asked for together travel together. */
const settle = () => vi.advanceTimersByTimeAsync(BATCH_DELAY_MS);

describe('useMdiIcons store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis); // the loader runs in the browser only
    vi.stubGlobal('localStorage', new MemoryStorage());
  });
  afterEach(() => {
    vi.useRealTimers();
    resetFakes();
  });

  describe('want', () => {
    it('asks once for the icons asked for within a moment, and keeps them', async () => {
      const { client, cache, useMdiIcons } = await load();
      const { want } = useMdiIcons.getState().actions;
      want('lamp');
      want('door');
      want('lamp');
      expect(client.callsTo('fetchBatch')).toHaveLength(0);
      await settle();
      expect(client.callsTo('fetchBatch')).toHaveLength(1);
      expect(client.callsTo('fetchBatch')[0].args).toEqual([['lamp', 'door'], false]);
      expect(Object.keys(useMdiIcons.getState().icons)).toEqual(['lamp', 'door']);
      expect(cache.callsTo('write')).toHaveLength(1);
      expect(cache.saved.order).toEqual(['lamp', 'door']);
    });

    it('does not ask again for an icon it already has', async () => {
      const { client, useMdiIcons } = await load();
      useMdiIcons.getState().actions.want('lamp');
      await settle();
      useMdiIcons.getState().actions.want('lamp');
      await settle();
      expect(client.callsTo('fetchBatch')).toHaveLength(1);
    });

    it('ignores what is not an icon name', async () => {
      const { client, useMdiIcons } = await load();
      useMdiIcons.getState().actions.want('../x');
      useMdiIcons.getState().actions.want('Lamp');
      await settle();
      expect(client.callsTo('fetchBatch')).toHaveLength(0);
    });

    it('splits a long list into batches of 24', async () => {
      const { client, useMdiIcons } = await load();
      for (let i = 0; i < 30; i++) useMdiIcons.getState().actions.want(`icon-${i}`);
      await settle();
      await settle();
      expect(client.callsTo('fetchBatch').map((c) => (c.args[0] as string[]).length)).toEqual([
        24, 6,
      ]);
    });

    it('waits 10 minutes before asking again for an icon the service does not have', async () => {
      const { client, useMdiIcons } = await load();
      useMdiIcons.getState().actions.want('nope');
      await settle();
      useMdiIcons.getState().actions.want('nope');
      await settle();
      expect(client.callsTo('fetchBatch')).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(10 * 60_000);
      useMdiIcons.getState().actions.want('nope');
      await settle();
      expect(client.callsTo('fetchBatch')).toHaveLength(2);
    });

    it('says it is offline after a failed ask and tries again after a minute', async () => {
      const { client, useMdiIcons } = await load();
      client.failNext('fetchBatch', new Error('Icons could not be downloaded right now.'));
      useMdiIcons.getState().actions.want('lamp');
      await settle();
      expect(useMdiIcons.getState().problem).toBe('offline');
      useMdiIcons.getState().actions.want('lamp');
      await settle();
      expect(client.callsTo('fetchBatch')).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(60_000);
      useMdiIcons.getState().actions.want('lamp');
      await settle();
      expect(client.callsTo('fetchBatch')).toHaveLength(2);
      expect(useMdiIcons.getState()).toMatchObject({ problem: null, icons: { lamp: LAMP } });
    });

    it('stops asking for good when the server has icon downloads switched off', async () => {
      const { client, useMdiIcons } = await load();
      client.off = true;
      useMdiIcons.getState().actions.want('lamp');
      await settle();
      expect(useMdiIcons.getState().problem).toBe('off');
      useMdiIcons.getState().actions.want('door');
      await settle();
      expect(client.callsTo('fetchBatch')).toHaveLength(1);
    });

    it('asks nothing on the guest page', async () => {
      vi.stubGlobal('location', { pathname: '/view/abcdefghijklmnopqrstuv' });
      const { client, useMdiIcons } = await load();
      useMdiIcons.getState().actions.want('lamp');
      await settle();
      expect(client.callsTo('fetchBatch')).toHaveLength(0);
    });
  });

  describe('init', () => {
    it('shows the icons saved on this device without asking for them', async () => {
      const saved = cacheWith(EMPTY_CACHE, { lamp: LAMP });
      const { client, useMdiIcons } = await load(saved);
      useMdiIcons.getState().actions.init();
      expect(useMdiIcons.getState().icons).toEqual({ lamp: LAMP });
      useMdiIcons.getState().actions.want('lamp');
      await settle();
      expect(client.callsTo('fetchBatch')).toHaveLength(0);
    });

    it('reads the saved icons once', async () => {
      const { cache, useMdiIcons } = await load();
      useMdiIcons.getState().actions.init();
      useMdiIcons.getState().actions.init();
      useMdiIcons.getState().actions.want('lamp');
      expect(cache.callsTo('read')).toHaveLength(1);
    });
  });

  describe('destroy', () => {
    it('forgets the icons and cancels what was waiting to be asked', async () => {
      const { client, useMdiIcons } = await load();
      useMdiIcons.getState().actions.want('lamp');
      useMdiIcons.getState().actions.destroy();
      await settle();
      expect(client.callsTo('fetchBatch')).toHaveLength(0);
      expect(useMdiIcons.getState()).toMatchObject({ icons: {}, problem: null });
    });
  });

  describe('searchMdi', () => {
    it('searches the service, and says guests search for nothing', async () => {
      const { searchMdi } = await load();
      expect(await searchMdi('do')).toEqual(['door']);
      vi.stubGlobal('location', { pathname: '/view/x' });
      expect(await searchMdi('do')).toEqual([]);
    });

    it('hands the failure of the service to the picker', async () => {
      const { client, searchMdi } = await load();
      client.failNext('search', new Error('Icons could not be searched right now.'));
      await expect(searchMdi('lamp')).rejects.toThrow('searched');
    });
  });
});

describe('useIconSettings store', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new MemoryStorage());
  });
  afterEach(resetFakes);

  it('takes the icons of Home Assistant unless told otherwise', async () => {
    const { useIconSettings } = await load();
    expect(useIconSettings.getState()).toMatchObject({ source: 'ha', recent: [] });
  });

  it('remembers the source and the icons chosen lately, newest first without repeats', async () => {
    const { useIconSettings } = await load();
    useIconSettings.getState().setSource('doshy');
    for (const name of ['lamp', 'door', 'lamp']) useIconSettings.getState().remember(name);
    expect(useIconSettings.getState()).toMatchObject({ source: 'doshy', recent: ['lamp', 'door'] });
  });

  it('keeps the choice on this device', async () => {
    const { useIconSettings } = await load();
    useIconSettings.getState().remember('lamp');
    expect(JSON.parse(localStorage.getItem('housey-icons') ?? '{}').state).toEqual({
      source: 'ha',
      recent: ['lamp'],
    });
  });
});
