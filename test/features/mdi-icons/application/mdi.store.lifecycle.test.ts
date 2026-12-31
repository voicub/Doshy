import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MDI_TYPES } from '@/features/mdi-icons/domain/mdi-icons.types';
import type { IMdiCacheRepository } from '@/features/mdi-icons/domain/mdi-cache.repository.interface';
import type { IMdiClient } from '@/features/mdi-icons/domain/mdi.http.repository.interface';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import {
  expectInitDestroyCycle,
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';
import { FakeMdiCacheRepository } from '@test/features/mdi-icons/domain/mdi-cache.repository.fake';
import { FakeMdiClient } from '@test/features/mdi-icons/domain/mdi.http.repository.fake';
import { EMPTY_CACHE } from '@/features/mdi-icons/domain/mdi.utils';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const BATCH_DELAY_MS = 40;

class MemoryStorage {
  private readonly data = new Map<string, string>();
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, v);
  removeItem = (k: string) => void this.data.delete(k);
}

async function load() {
  vi.resetModules();
  const client = bindFake<IMdiClient>(MDI_TYPES.Client, new FakeMdiClient()) as FakeMdiClient;
  const cache = bindFake<IMdiCacheRepository>(
    MDI_TYPES.Cache,
    new FakeMdiCacheRepository(EMPTY_CACHE),
  ) as FakeMdiCacheRepository;
  const { useMdiIcons } = await import('@/features/mdi-icons/application/mdi.store');
  return { client, cache, useMdiIcons, actions: () => useMdiIcons.getState().actions };
}

describe('mdi store lifecycle', () => {
  let fakes: BrowserFakes;
  beforeEach(() => {
    resetFakes();
    fakes = installBrowserFakes();
    vi.stubGlobal('localStorage', new MemoryStorage());
  });
  afterEach(() => fakes.restore());

  it('forgets the drawings and stops the loader on destroy, and starts again on the next ask', async () => {
    const { useMdiIcons, actions } = await load();
    await expectInitDestroyCycle({
      fakes,
      init: () => {
        actions().init();
        actions().want('lamp');
      },
      destroy: () => actions().destroy(),
      large: () => Object.keys(useMdiIcons.getState().icons).length,
    });
  });

  it('writes nothing when a batch answers after destroy', async () => {
    const { client, cache, useMdiIcons, actions } = await load();
    const release = client.holdNext('fetchBatch');
    actions().want('lamp');
    await vi.advanceTimersByTimeAsync(BATCH_DELAY_MS);
    expect(client.callsTo('fetchBatch')).toHaveLength(1);
    actions().destroy();
    release();
    await vi.advanceTimersByTimeAsync(BATCH_DELAY_MS);
    expect(Object.keys(useMdiIcons.getState().icons)).toEqual([]);
    expect(cache.callsTo('write')).toHaveLength(0);
    expect(fakes.resources().timers).toBe(0);
  });

  it('does not report a failure that arrives after destroy', async () => {
    const { client, useMdiIcons, actions } = await load();
    client.failNext('fetchBatch');
    const release = client.holdNext('fetchBatch');
    actions().want('lamp');
    await vi.advanceTimersByTimeAsync(BATCH_DELAY_MS);
    actions().destroy();
    release();
    await vi.advanceTimersByTimeAsync(BATCH_DELAY_MS);
    expect(useMdiIcons.getState().problem).toBeNull();
  });
});
