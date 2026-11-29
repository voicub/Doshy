import { create } from 'zustand';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARS } from '@/features/catalog/domain/catalog-cars.utils';
import { makeCarModelEntry } from '@test/features/cars/domain/car-model.fixture';

const [CAR, OTHER] = Object.keys(CARS);
type Item = { id: string; kind: string };

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

afterEach(() => vi.useRealTimers());

/** The watcher on a plan that starts empty, with the clock stopped and the switch as given. */
async function load(autoFetch: boolean, jobs: Record<string, unknown> = {}) {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal('window', {}); // the watcher only runs in a browser
  vi.doMock('@/core/services/db/db-storage.utils', () => ({
    dbStorage: () => ({
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
      bind: () => undefined,
    }),
  }));
  const plan = create<{ plan: { items: Item[] } }>(() => ({ plan: { items: [] } }));
  vi.doMock('@/features/plans/application/plans.store', () => ({ useStore: plan }));
  const upgradeCar = vi.fn();
  vi.doMock('@/features/cars/application/car-auto.store', () => ({
    useCarJobs: create(() => ({ jobs, actions: { upgradeCar } })),
  }));
  const { useCarModels } = await import('@/features/cars/application/car-model.store');
  useCarModels.getState().setAutoFetch(autoFetch);
  await import('@/features/cars/application/car-auto-watch.runtime');
  const place = async (...items: Item[]) => {
    plan.setState((s) => ({ plan: { items: [...s.plan.items, ...items] } }));
    await vi.dynamicImportSettled();
  };
  return { place, upgradeCar, useCarModels };
}

const car = (id: string, kind = CAR): Item => ({ id, kind });

describe('the watcher for "fetch a real model when I place a car"', () => {
  it('starts the automatic pick of a car placed after start-up', async () => {
    const { place, upgradeCar } = await load(true);
    await vi.advanceTimersByTimeAsync(6000);

    await place(car('c1'));

    expect(upgradeCar).toHaveBeenCalledExactlyOnceWith(CAR);
  });

  it('ignores cars that appear while the app is still starting up', async () => {
    const { place, upgradeCar } = await load(true);
    await vi.advanceTimersByTimeAsync(5000);

    await place(car('c1'));

    expect(upgradeCar).not.toHaveBeenCalled();
  });

  it('does nothing while the setting is off', async () => {
    const { place, upgradeCar } = await load(false);
    await vi.advanceTimersByTimeAsync(6000);

    await place(car('c1'));

    expect(upgradeCar).not.toHaveBeenCalled();
  });

  it('treats many cars at once as a loaded plan', async () => {
    const { place, upgradeCar } = await load(true);
    await vi.advanceTimersByTimeAsync(6000);

    await place(car('c1'), car('c2'), car('c3'));

    expect(upgradeCar).not.toHaveBeenCalled();
  });

  it('starts one pick per new kind when one or two cars are placed', async () => {
    const { place, upgradeCar } = await load(true);
    await vi.advanceTimersByTimeAsync(6000);

    await place(car('c1', CAR), car('c2', OTHER));

    expect(upgradeCar.mock.calls.map(([k]) => k).sort()).toEqual([CAR, OTHER].sort());
  });

  it('skips a car that already has a real model, and one whose pick was tried this session', async () => {
    const { place, upgradeCar, useCarModels } = await load(true, { [OTHER]: { state: 'failed' } });
    useCarModels.getState().assign(CAR, makeCarModelEntry());
    await vi.advanceTimersByTimeAsync(6000);

    await place(car('c1', CAR), car('c2', OTHER));

    expect(upgradeCar).not.toHaveBeenCalledWith(CAR);
    expect(upgradeCar).not.toHaveBeenCalledWith(OTHER);
  });

  it('ignores new things that are not cars', async () => {
    const { place, upgradeCar } = await load(true);
    await vi.advanceTimersByTimeAsync(6000);

    await place({ id: 's1', kind: 'sofa' });

    expect(upgradeCar).not.toHaveBeenCalled();
  });
});
