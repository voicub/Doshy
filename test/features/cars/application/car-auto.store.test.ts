import { create } from 'zustand';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bindFake } from '@test/core/di/container.fake';
import type { ICarImportClient } from '@/features/cars/domain/car-import.http.repository.interface';
import type { ICarImportUseCase } from '@/features/cars/domain/car-import.usecase.interface';
import { CARS_TYPES } from '@/features/cars/domain/cars.types';
import { CARS } from '@/features/catalog/domain/catalog-cars.utils';
import { FakeModelStore } from '@test/features/models/domain/model-store.fake';
import type { IModelStore } from '@/features/models/domain/model-store.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { FakeCarImportClient } from '@test/features/cars/domain/car-import.client.fake';
import { FakeCarImportUseCase } from '@test/features/cars/domain/car-import.usecase.fake';
import {
  makeAttribution,
  makeAutoDownload,
  makeCarModelEntry,
} from '@test/features/cars/domain/car-model.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const [CAR, OTHER] = Object.keys(CARS);
const UID_A = 'a'.repeat(32);
const UID_B = 'b'.repeat(32);

afterEach(() => vi.useRealTimers());

async function load(planKinds: string[] = []) {
  vi.resetModules(); // a fresh store per test
  vi.doMock('@/core/services/db/db-storage.utils', () => ({
    dbStorage: () => ({
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
      bind: () => undefined,
    }),
  }));
  const plan = { items: planKinds.map((kind, i) => ({ id: `i${i}`, kind })) };
  vi.doMock('@/features/plans/application/plans.store', () => ({
    useStore: create(() => ({ plan })),
  }));
  const client = bindFake<ICarImportClient>(CARS_TYPES.ImportClient, new FakeCarImportClient());
  const importer = bindFake<ICarImportUseCase>(
    CARS_TYPES.ImportUseCase,
    new FakeCarImportUseCase(),
  );
  bindFake<IModelStore>(MODELS_TYPES.ModelStore, new FakeModelStore());
  const { useCarJobs } = await import('@/features/cars/application/car-auto.store');
  const { useCarModels } = await import('@/features/cars/application/car-model.store');
  // the same copy of the class the store checks with (resetModules gave it a new one)
  const { FinderError } = await import('@/features/cars/domain/car-import.errors');
  const job = (id: string) => useCarJobs.getState().jobs[id];
  const finished = (id: string) =>
    vi.waitFor(() => expect(['done', 'failed']).toContain(job(id)?.state));
  return {
    client: client as FakeCarImportClient,
    importer: importer as FakeCarImportUseCase,
    useCarJobs,
    useCarModels,
    FinderError,
    job,
    finished,
  };
}

describe('upgradeCar', () => {
  it('downloads the pick, prepares it, assigns it to the car and reports the credits', async () => {
    const { client, importer, useCarJobs, useCarModels, job, finished } = await load();
    client.picks = [
      makeAutoDownload({
        attribution: makeAttribution({ uid: UID_A, name: 'Golf', author: 'Ann' }),
        pick: { uid: UID_A, score: 90, heavy: false },
        alternatives: [
          {
            uid: UID_B,
            name: 'Golf 2',
            author: 'Bob',
            license: { slug: 'by', label: 'CC BY' },
            faces: 9000,
            url: 'https://sketchfab.com/x',
            score: 70,
          },
        ],
      }),
    ];

    useCarJobs.getState().actions.upgradeCar(CAR);
    expect(job(CAR)).toMatchObject({ state: 'queued', label: 'Waiting' });
    await finished(CAR);

    expect(job(CAR)).toMatchObject({
      state: 'done',
      f: 1,
      message: 'Using "Golf" by Ann',
      tried: [UID_A],
    });
    expect(job(CAR).alternatives.map((a) => a.uid)).toEqual([UID_B]);
    expect(client.callsTo('autoDownload')[0].args).toEqual([CAR, []]);
    expect(importer.callsTo('keepCarModel')).toHaveLength(1);
    expect(useCarModels.getState().models[CAR].resource).toBe('carmodel-aaaaaaaa-fake01');
  });

  it('passes over the models it was told to skip', async () => {
    const { client, useCarJobs, finished } = await load();

    useCarJobs.getState().actions.upgradeCar(CAR, ['old-uid']);
    await finished(CAR);

    expect(client.callsTo('autoDownload')[0].args).toEqual([CAR, ['old-uid']]);
  });

  it('leaves a car that is already queued or working alone', async () => {
    const { client, useCarJobs, finished } = await load();
    const release = client.holdNext('autoDownload');

    useCarJobs.getState().actions.upgradeCar(CAR);
    await vi.waitFor(() => expect(useCarJobs.getState().jobs[CAR].state).toBe('working'));
    useCarJobs.getState().actions.upgradeCar(CAR);
    release();
    await finished(CAR);

    expect(client.callsTo('autoDownload')).toHaveLength(1);
  });

  it('runs the cars one after another', async () => {
    const { client, useCarJobs, job, finished } = await load();
    const release = client.holdNext('autoDownload');

    useCarJobs.getState().actions.upgradeCar(CAR);
    useCarJobs.getState().actions.upgradeCar(OTHER);
    await vi.waitFor(() => expect(job(CAR).state).toBe('working'));
    expect(job(OTHER).state).toBe('queued');
    expect(client.callsTo('autoDownload')).toHaveLength(1);

    release();
    await finished(OTHER);
    expect(client.callsTo('autoDownload').map((c) => c.args[0])).toEqual([CAR, OTHER]);
  });

  it('says it needs a token and stops trying new cars until the token is there', async () => {
    const { client, useCarJobs, FinderError, job, finished } = await load();
    client.failNext('autoDownload', new FinderError('needs_token', 'No token'));

    useCarJobs.getState().actions.upgradeCar(CAR);
    await finished(CAR);
    expect(job(CAR)).toMatchObject({ state: 'failed', needsToken: true, message: 'No token' });

    useCarJobs.getState().actions.upgradeCar(OTHER);
    await finished(OTHER);
    expect(job(OTHER)).toMatchObject({
      state: 'failed',
      needsToken: true,
      label: 'Needs a Sketchfab token',
    });
    expect(client.callsTo('autoDownload')).toHaveLength(1);

    client.token = true;
    expect(await useCarJobs.getState().actions.recheckToken()).toBe(true);
    useCarJobs.getState().actions.upgradeCar(OTHER);
    await finished(OTHER);
    expect(job(OTHER).state).toBe('done');
  });

  it('keeps refusing while the token is still missing', async () => {
    const { client, useCarJobs, FinderError, job, finished } = await load();
    client.failNext('autoDownload', new FinderError('needs_token', 'No token'));
    useCarJobs.getState().actions.upgradeCar(CAR);
    await finished(CAR);

    client.token = false;
    expect(await useCarJobs.getState().actions.recheckToken()).toBe(false);
    useCarJobs.getState().actions.upgradeCar(OTHER);
    await finished(OTHER);

    expect(job(OTHER).needsToken).toBe(true);
  });

  it('waits and tries again when Sketchfab is busy, then gives up after three waits', async () => {
    const { client, useCarJobs, FinderError, job } = await load();
    vi.useFakeTimers();
    for (let i = 0; i < 4; i++)
      client.failNext('autoDownload', new FinderError('rate_limited', 'Slow down'));

    useCarJobs.getState().actions.upgradeCar(CAR);
    await vi.advanceTimersByTimeAsync(0);
    expect(job(CAR).label).toBe('Sketchfab is busy, waiting a moment');
    for (let i = 0; i < 3; i++) await vi.advanceTimersByTimeAsync(20_000);

    expect(client.callsTo('autoDownload')).toHaveLength(4);
    expect(job(CAR)).toMatchObject({ state: 'failed', message: 'Slow down' });
  });

  it('retries after a rate limit and finishes when the next try works', async () => {
    const { client, useCarJobs, FinderError, job } = await load();
    vi.useFakeTimers();
    client.failNext('autoDownload', new FinderError('rate_limited', 'Slow down'));

    useCarJobs.getState().actions.upgradeCar(CAR);
    await vi.advanceTimersByTimeAsync(20_000);
    await vi.advanceTimersByTimeAsync(0);

    expect(job(CAR).state).toBe('done');
  });

  it('tries the next model when one cannot be prepared, up to twice, then gives up', async () => {
    const { client, importer, useCarJobs, FinderError, job, finished } = await load();
    client.picks = [
      makeAutoDownload({ pick: { uid: UID_A, score: 9, heavy: false } }),
      makeAutoDownload({ pick: { uid: UID_B, score: 8, heavy: false } }),
    ];
    for (let i = 0; i < 3; i++)
      importer.failNext('keepCarModel', new FinderError('invalid_model', 'Not a car'));

    useCarJobs.getState().actions.upgradeCar(CAR);
    await finished(CAR);

    expect(importer.callsTo('keepCarModel')).toHaveLength(3);
    expect(job(CAR)).toMatchObject({ state: 'failed', message: 'Not a car', needsToken: false });
  });

  it('recovers when the first model is bad and the next is good', async () => {
    const { importer, useCarJobs, job, finished } = await load();
    importer.failNext('keepCarModel', new Error('broken file'));

    useCarJobs.getState().actions.upgradeCar(CAR);
    await finished(CAR);

    expect(job(CAR).state).toBe('done');
  });

  it('shows any other failure as a model that could not be prepared', async () => {
    const { client, useCarJobs, job, finished } = await load();
    client.failNext('autoDownload', new Error('boom'));

    useCarJobs.getState().actions.upgradeCar(CAR);
    await finished(CAR);

    expect(job(CAR)).toMatchObject({
      state: 'failed',
      message: 'That model could not be prepared.',
    });
  });
});

describe('tryNext', () => {
  it('skips the model the car has now and the ones already tried', async () => {
    const { client, useCarJobs, useCarModels, finished } = await load();
    useCarModels
      .getState()
      .assign(CAR, makeCarModelEntry({ attribution: makeAttribution({ uid: UID_A }) }));

    useCarJobs.getState().actions.tryNext(CAR);
    await finished(CAR);

    expect(client.callsTo('autoDownload')[0].args).toEqual([CAR, [UID_A]]);
  });

  it('without a model it simply starts', async () => {
    const { client, useCarJobs, finished } = await load();
    useCarJobs.getState().actions.tryNext(CAR);
    await finished(CAR);
    expect(client.callsTo('autoDownload')[0].args).toEqual([CAR, []]);
  });
});

describe('upgradeAll', () => {
  it('queues every car kind in the plan that has no real model and says how many', async () => {
    const { client, useCarJobs, useCarModels, finished } = await load([CAR, CAR, OTHER, 'sofa']);
    useCarModels.getState().assign(OTHER, makeCarModelEntry());

    expect(useCarJobs.getState().actions.carsToUpgrade()).toEqual([CAR]);
    expect(useCarJobs.getState().actions.upgradeAll()).toBe(1);
    await finished(CAR);

    expect(client.callsTo('autoDownload').map((c) => c.args[0])).toEqual([CAR]);
  });

  it('does not queue a car that is already on its way', async () => {
    const { client, useCarJobs, finished } = await load([CAR]);
    const release = client.holdNext('autoDownload');
    useCarJobs.getState().actions.upgradeCar(CAR);

    expect(useCarJobs.getState().actions.upgradeAll()).toBe(0);
    release();
    await finished(CAR);
  });
});
