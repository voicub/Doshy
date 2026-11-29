import { describe, expect, it, vi } from 'vitest';
import { bindFake } from '@test/core/di/container.fake';
import { FakeModelStore } from '@test/features/models/domain/model-store.fake';
import type { IModelStore } from '@/features/models/domain/model-store.service.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { makeAttribution, makeCarModelEntry } from '@test/features/cars/domain/car-model.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

/** The database backed storage replaced by a map, with the same `bind` the real one has. */
function stubStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const bound: (() => void)[] = [];
  vi.doMock('@/core/services/db/db-storage.utils', () => ({
    dbStorage: () => ({
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      bind: (fn: () => void) => void bound.push(fn),
    }),
  }));
  return { data, rehydrate: () => bound.forEach((fn) => fn()) };
}

async function load(initial?: Record<string, string>) {
  vi.resetModules(); // a fresh store per test
  const storage = stubStorage(initial);
  const models = new FakeModelStore();
  bindFake<IModelStore>(MODELS_TYPES.ModelStore, models);
  const { useCarModels } = await import('@/features/cars/application/car-model.store');
  return { models, storage, useCarModels };
}

const CAR = 'car_mitsubishi_asx_2016';
const OTHER = 'car_mitsubishi_outlander';
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('useCarModels', () => {
  it('starts without real models and with the automatic fetch off', async () => {
    const { useCarModels } = await load();
    expect(useCarModels.getState()).toMatchObject({ models: {}, autoFetch: false });
  });

  it('assigns a model to a car and keeps the previous file when another car still uses it', async () => {
    const { useCarModels, models } = await load();
    const shared = makeCarModelEntry({ resource: 'carmodel-shared' });
    useCarModels.getState().assign(CAR, shared);
    useCarModels.getState().assign(OTHER, shared);

    useCarModels.getState().assign(CAR, makeCarModelEntry({ resource: 'carmodel-new' }));
    await settle();

    expect(useCarModels.getState().models[CAR].resource).toBe('carmodel-new');
    expect(models.callsTo('delete')).toHaveLength(0);
  });

  it('deletes the previous model file once no car uses it any more', async () => {
    const { useCarModels, models } = await load();
    useCarModels.getState().assign(CAR, makeCarModelEntry({ resource: 'carmodel-old' }));

    useCarModels.getState().assign(CAR, makeCarModelEntry({ resource: 'carmodel-new' }));
    await settle();

    expect(models.callsTo('delete').map((c) => c.args[0])).toEqual(['carmodel-old']);
  });

  it('does not delete the file when the same model is assigned again', async () => {
    const { useCarModels, models } = await load();
    const entry = makeCarModelEntry();
    useCarModels.getState().assign(CAR, entry);

    useCarModels.getState().assign(CAR, { ...entry, bytes: 1 });
    await settle();

    expect(models.callsTo('delete')).toHaveLength(0);
  });

  it('going back to the built-in model forgets the car and deletes its file', async () => {
    const { useCarModels, models } = await load();
    useCarModels.getState().assign(CAR, makeCarModelEntry({ resource: 'carmodel-a' }));
    useCarModels.getState().assign(OTHER, makeCarModelEntry({ resource: 'carmodel-b' }));

    useCarModels.getState().clear(CAR);
    await settle();

    expect(Object.keys(useCarModels.getState().models)).toEqual([OTHER]);
    expect(models.callsTo('delete').map((c) => c.args[0])).toEqual(['carmodel-a']);
  });

  it('a failing delete of the file does not break the choice', async () => {
    const { useCarModels, models } = await load();
    useCarModels.getState().assign(CAR, makeCarModelEntry({ resource: 'carmodel-a' }));
    models.failNext('delete');

    useCarModels.getState().clear(CAR);
    await settle();

    expect(useCarModels.getState().models).toEqual({});
  });

  it('patch nudges the fitting inside its limits and changes the paint choices', async () => {
    const { useCarModels } = await load();
    useCarModels.getState().assign(CAR, makeCarModelEntry());

    useCarModels
      .getState()
      .patch(CAR, { calib: { scale: 9, yOffset: -9 }, paintKey: 'Body', keepOriginal: true });

    const { calib, paintKey, keepOriginal } = useCarModels.getState().models[CAR];
    expect(calib.scale).toBe(1.25);
    expect(calib.yOffset).toBe(-0.5);
    expect(paintKey).toBe('Body');
    expect(keepOriginal).toBe(true);
  });

  it('patch of a car without a real model changes nothing', async () => {
    const { useCarModels } = await load();
    useCarModels.getState().patch(CAR, { paintKey: 'Body' });
    expect(useCarModels.getState().models).toEqual({});
  });

  it('saves the choices and the switch, and reads them back checked on the next load', async () => {
    const first = await load();
    first.useCarModels
      .getState()
      .assign(CAR, makeCarModelEntry({ attribution: makeAttribution() }));
    first.useCarModels.getState().setAutoFetch(true);

    const saved = Object.fromEntries(first.storage.data);
    const second = await load(saved);
    second.storage.rehydrate();
    await settle();

    expect(second.useCarModels.getState().autoFetch).toBe(true);
    expect(second.useCarModels.getState().models[CAR].resource).toBe('carmodel-aaaaaaaa-abc123');
  });

  it('drops stored entries that cannot be trusted and keeps the rest', async () => {
    const good = makeCarModelEntry();
    const stored = JSON.stringify({
      state: {
        models: { [CAR]: good, notacar: good, [OTHER]: { resource: 'x y', attribution: {} } },
        autoFetch: 'yes',
      },
      version: 1,
    });
    const { useCarModels, storage } = await load({ 'housey-car-models': stored });
    storage.rehydrate();
    await settle();

    expect(Object.keys(useCarModels.getState().models)).toEqual([CAR]);
    expect(useCarModels.getState().autoFetch).toBe(false);
  });
});
