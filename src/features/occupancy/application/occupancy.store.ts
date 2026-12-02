import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { dbStorage } from '@/core/services/db/db-storage.utils';
import {
  defaultOccupancySettings,
  parseOccupancySettings,
  type Hold,
  type OccupancySettings,
  type Privacy,
} from '@/features/occupancy/domain/occupancy.model';

type Actions = {
  setPrivacy: (privacy: Privacy) => void;
  setHold: (hold: Hold) => void;
  /** A person who never shows their name: drawn as a silhouette and listed as "Someone". */
  setAnonymous: (entity: string, anonymous: boolean) => void;
  replace: (s: OccupancySettings) => void;
};

const VERSION = 1;
const storage = dbStorage('housey-occupancy', 'settings', VERSION);

/** Privacy, hold time and who opted out of being named. Saved with the other display settings; anything unreadable falls back to the defaults. */
export const useOccupancySettings = create<OccupancySettings & Actions>()(
  persist(
    (set, get) => ({
      ...defaultOccupancySettings(),
      setPrivacy: (privacy) => set({ privacy }),
      setHold: (hold) => set({ hold }),
      setAnonymous: (entity, anonymous) =>
        set({
          anonymous: anonymous
            ? [...new Set([...get().anonymous, entity])]
            : get().anonymous.filter((e) => e !== entity),
        }),
      replace: (s) => set(parseOccupancySettings(s)),
    }),
    {
      name: 'housey-occupancy',
      version: VERSION,
      storage: createJSONStorage(() => storage),
      partialize: (s): OccupancySettings => ({
        privacy: s.privacy,
        hold: s.hold,
        anonymous: s.anonymous,
      }),
      migrate: parseOccupancySettings,
      merge: (persisted, current) => ({ ...current, ...parseOccupancySettings(persisted) }),
    },
  ),
);
storage.bind(() => void useOccupancySettings.persist.rehydrate());
