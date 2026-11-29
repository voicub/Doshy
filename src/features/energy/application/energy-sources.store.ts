// The energy sources the user picked (global setting `housey-energy`). The live figures computed from them are `use-energy.ts`.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { dbStorage } from '@/core/services/db/db-storage.utils';
import { isRecord } from '@/core/utils/guards.utils';
import { parseSources, type EnergySources } from '@/features/energy/domain/energy.utils';

type State = {
  sources: EnergySources;
  /** Changes some fields (an undefined value clears one); the result is validated like a stored value. */
  patch: (p: Partial<EnergySources>) => void;
  /** Replaces everything (used by "Find them for me" and "Clear all"). */
  replace: (s: EnergySources) => void;
};

const storage = dbStorage('housey-energy', 'settings', 0);

export const useEnergy = create<State>()(
  persist(
    (set) => ({
      sources: parseSources(undefined),
      patch: (p) => set((s) => ({ sources: parseSources({ ...s.sources, ...p }) })),
      replace: (sources) => set({ sources: parseSources(sources) }),
    }),
    {
      name: 'housey-energy',
      storage: createJSONStorage(() => storage),
      partialize: (s) => ({ sources: s.sources }),
      // a stale or hand-edited value must not leave a malformed sensor id behind
      merge: (persisted, current) => ({
        ...current,
        sources: parseSources(isRecord(persisted) ? persisted.sources : undefined),
      }),
    },
  ),
);
storage.bind(() => void useEnergy.persist.rehydrate());
