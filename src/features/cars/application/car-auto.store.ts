import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import '@/features/cars/domain/cars.module';
import { useCarModels } from './car-model.store';
import { carKindsToUpgrade } from '@/features/cars/domain/car-auto.utils';
import { FinderError } from '@/features/cars/domain/car-import.errors';
import type { ICarImportClient } from '@/features/cars/domain/car-import.http.repository.interface';
import type { AutoAlt } from '@/features/cars/domain/car-import.model';
import type { ICarImportUseCase } from '@/features/cars/domain/car-import.usecase.interface';
import { CARS_TYPES } from '@/features/cars/domain/cars.types';
import { useStore } from '@/features/plans/application/plans.store';

/**
 * Automatic real models: the server picks the best Sketchfab model for a catalogue car, we optimise and fit it and assign it. Jobs run one
 * after another in the background (the UI only shows their progress), so "Upgrade all cars in my plan" never blocks anything.
 */
export type CarJob = {
  state: 'queued' | 'working' | 'done' | 'failed';
  f: number; // 0..1
  label: string; // what is happening, in plain words
  message?: string; // the result or the reason it failed
  needsToken?: boolean;
  alternatives: AutoAlt[];
  tried: string[]; // uids already used for this car (so "try the next one" moves on)
};

type CarJobsActions = {
  /** Queue one car's automatic pick. `skip` = models to pass over ("not right? try the next one"). A car that is already queued or working is left alone. */
  upgradeCar: (carId: string, skip?: string[]) => void;
  /** The next-best model for a car that already has one. */
  tryNext: (carId: string) => void;
  /** Catalogue cars standing in the plan that have no real model yet (each kind once). */
  carsToUpgrade: () => string[];
  /** "Upgrade all cars in my plan": queues every car kind that does not have a real model yet; returns how many were queued. */
  upgradeAll: () => number;
  /** The owner added the token: forget that it was missing, so queued and new jobs may run. */
  recheckToken: () => Promise<boolean>;
  /** Is a Sketchfab token set on the server? (Does not change the jobs.) */
  tokenStatus: () => Promise<boolean>;
};

type CarJobsState = { jobs: Record<string, CarJob>; actions: CarJobsActions };

const BLANK: CarJob = { state: 'queued', f: 0, label: 'Waiting', alternatives: [], tried: [] };
const RETRY_BUSY_MS = 20_000;
const MAX_BUSY_RETRIES = 3;
const MAX_BAD_MODELS = 2; // downloads that turned out unusable before giving up on a car

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const busyJob = (j: CarJob | undefined) => j?.state === 'queued' || j?.state === 'working';

const createCarJobs = (client: ICarImportClient, importer: ICarImportUseCase) =>
  create<CarJobsState>((set, get) => {
    let tokenMissing = false;
    let chain: Promise<void> = Promise.resolve();

    const patch = (carId: string, p: Partial<CarJob>) =>
      set((s) => ({ jobs: { ...s.jobs, [carId]: { ...(s.jobs[carId] ?? BLANK), ...p } } }));

    async function run(carId: string, skip: string[]) {
      if (tokenMissing)
        return patch(carId, {
          state: 'failed',
          needsToken: true,
          label: 'Needs a Sketchfab token',
          message: 'Add your Sketchfab token first (see the steps), then try again.',
        });
      patch(carId, {
        state: 'working',
        f: 0.04,
        label: 'Looking for the best model',
        needsToken: false,
        message: undefined,
      });
      const tried = [...skip];
      let busy = 0;
      let bad = 0;
      for (;;) {
        try {
          const r = await client.autoDownload(carId, tried);
          tried.push(r.pick.uid);
          patch(carId, { f: 0.2, label: 'Preparing the model' });
          try {
            const { entry } = await importer.keepCarModel(r.buf, r.attribution, (f, label) =>
              patch(carId, { f: 0.2 + f * 0.8, label }),
            );
            useCarModels.getState().assign(carId, entry);
            patch(carId, {
              state: 'done',
              f: 1,
              label: 'Done',
              message: `Using "${r.attribution.name}" by ${r.attribution.author}`,
              alternatives: r.alternatives,
              tried,
            });
            return;
          } catch (e) {
            if (++bad > MAX_BAD_MODELS) throw e;
            patch(carId, { f: 0.1, label: 'That one did not work, trying the next' });
            continue;
          }
        } catch (e) {
          const err =
            e instanceof FinderError
              ? e
              : new FinderError('invalid_model', 'That model could not be prepared.');
          if (err.code === 'rate_limited' && ++busy <= MAX_BUSY_RETRIES) {
            patch(carId, { label: 'Sketchfab is busy, waiting a moment' });
            await sleep(RETRY_BUSY_MS);
            continue;
          }
          if (err.code === 'needs_token') tokenMissing = true;
          patch(carId, {
            state: 'failed',
            f: 0,
            label: 'Could not use a real model',
            message: err.message,
            needsToken: err.code === 'needs_token',
            tried,
          });
          return;
        }
      }
    }

    const upgradeCar = (carId: string, skip: string[] = []) => {
      if (busyJob(get().jobs[carId])) return;
      patch(carId, { ...BLANK, tried: skip, alternatives: [] });
      chain = chain.then(() => run(carId, skip)).catch(() => undefined);
    };

    const carsToUpgrade = () =>
      carKindsToUpgrade(useStore.getState().plan.items, useCarModels.getState().models);

    return {
      jobs: {},
      actions: {
        upgradeCar,
        tryNext: (carId) => {
          const uid = useCarModels.getState().models[carId]?.attribution.uid;
          const tried = get().jobs[carId]?.tried ?? [];
          upgradeCar(carId, [...new Set([...tried, ...(uid ? [uid] : [])])]);
        },
        carsToUpgrade,
        upgradeAll: () => {
          const todo = carsToUpgrade().filter((k) => !busyJob(get().jobs[k]));
          for (const k of todo) upgradeCar(k);
          return todo.length;
        },
        recheckToken: async () => {
          const ok = await client.tokenStatus();
          if (ok) tokenMissing = false;
          return ok;
        },
        tokenStatus: () => client.tokenStatus(),
      },
    };
  });

export const useCarJobs = createCarJobs(
  getInjection<ICarImportClient>(CARS_TYPES.ImportClient),
  getInjection<ICarImportUseCase>(CARS_TYPES.ImportUseCase),
);
