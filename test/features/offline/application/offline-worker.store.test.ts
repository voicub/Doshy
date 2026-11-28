import { afterEach, describe, expect, it, vi } from 'vitest';
import { OFFLINE_TYPES } from '@/features/offline/domain/offline.types';
import type { IOfflineWorker } from '@/features/offline/domain/offline-worker.service.interface';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeOfflineWorker } from '@test/features/offline/domain/offline-worker.service.fake';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const NEW_WORKER = { scriptURL: 'https://doshy.test/sw.js' } as ServiceWorker;

async function load(supported = true) {
  vi.resetModules(); // a fresh store per test
  const worker = new FakeOfflineWorker();
  worker.isSupported = supported;
  bindFake<IOfflineWorker>(OFFLINE_TYPES.Worker, worker);
  return { worker, ...(await import('@/features/offline/application/offline-worker.store')) };
}

describe('useOfflineWorker store', () => {
  afterEach(resetFakes);

  it('starts with no update waiting and says whether the browser can run a worker', async () => {
    expect((await load()).useOfflineWorker.getState()).toMatchObject({
      waiting: null,
      supported: true,
    });
    expect((await load(false)).useOfflineWorker.getState().supported).toBe(false);
  });

  it('starts the worker once and shows a newer one that waits for Reload', async () => {
    const { worker, useOfflineWorker } = await load();
    await useOfflineWorker.getState().actions.init();
    worker.offer(NEW_WORKER);
    expect(useOfflineWorker.getState().waiting).toBe(NEW_WORKER);
    expect(worker.callsTo('start')).toHaveLength(1);
  });

  it('hands the waiting worker over when Reload is tapped, and does nothing without one', async () => {
    const { worker, useOfflineWorker } = await load();
    await useOfflineWorker.getState().actions.init();
    useOfflineWorker.getState().actions.applyUpdate();
    expect(worker.applied).toEqual([]);
    worker.offer(NEW_WORKER);
    useOfflineWorker.getState().actions.applyUpdate();
    expect(worker.applied).toEqual([NEW_WORKER]);
  });

  it('forgets the update when it is dismissed', async () => {
    const { worker, useOfflineWorker } = await load();
    await useOfflineWorker.getState().actions.init();
    worker.offer(NEW_WORKER);
    useOfflineWorker.getState().actions.dismissUpdate();
    expect(useOfflineWorker.getState().waiting).toBeNull();
  });

  it('clears the offline cache through the worker', async () => {
    const { worker, useOfflineWorker } = await load();
    await useOfflineWorker.getState().actions.clearCache();
    expect(worker.cleared).toBe(1);
  });

  it('stops listening and forgets the update on destroy', async () => {
    const { worker, useOfflineWorker } = await load();
    await useOfflineWorker.getState().actions.init();
    worker.offer(NEW_WORKER);
    useOfflineWorker.getState().actions.destroy();
    worker.offer(NEW_WORKER);
    expect(worker.callsTo('stop')).toHaveLength(1);
    expect(useOfflineWorker.getState().waiting).toBeNull();
  });
});
