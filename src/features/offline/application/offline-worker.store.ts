import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import '@/features/offline/domain/offline.module';
import type { IOfflineWorker } from '@/features/offline/domain/offline-worker.service.interface';
import { OFFLINE_TYPES } from '@/features/offline/domain/offline.types';

type OfflineWorkerData = {
  /** a newer worker has installed and is waiting for "Reload" */
  waiting: ServiceWorker | null;
};

type OfflineWorkerActions = {
  /** Called once from the dashboard: registers the worker (production builds only) and starts watching for a newer one. */
  init: () => Promise<void>;
  destroy: () => void;
  /** The user tapped "Reload": the waiting worker takes over, and the page reloads once when it has. */
  applyUpdate: () => void;
  /** Dismissing keeps the old version until the app is closed. */
  dismissUpdate: () => void;
  /** Display > "Clear offline cache": the way out if a cached copy ever misbehaves. The page reloads without a worker; a production build registers a fresh one. */
  clearCache: () => Promise<void>;
};

type OfflineWorkerState = OfflineWorkerData & {
  /** false on plain http (outside localhost) and in old browsers: the Display row is then absent */
  supported: boolean;
  actions: OfflineWorkerActions;
};

const createStore = (worker: IOfflineWorker) =>
  create<OfflineWorkerState>((set, get) => ({
    waiting: null,
    supported: worker.supported(),
    actions: {
      init: () => worker.start((waiting) => set({ waiting })),

      destroy: () => {
        worker.stop();
        set({ waiting: null });
      },

      applyUpdate: () => {
        const { waiting } = get();
        if (waiting) worker.applyUpdate(waiting);
      },

      dismissUpdate: () => set({ waiting: null }),

      clearCache: () => worker.clearCache(),
    },
  }));

export const useOfflineWorker = createStore(getInjection<IOfflineWorker>(OFFLINE_TYPES.Worker));
