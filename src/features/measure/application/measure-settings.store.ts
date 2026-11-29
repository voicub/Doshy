import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { dbStorage } from '@/core/services/db/db-storage.utils';
import {
  DEFAULT_MEASURE_SETTINGS,
  readMeasureSettings,
  type MeasureSettings,
} from '@/features/measure/domain/measure-settings.model';

type SettingsState = MeasureSettings & { patch: (p: Partial<MeasureSettings>) => void };

const storage = dbStorage('housey-measure', 'settings', 0);

/** The owner's choices for the measuring tools: kept with the other settings, the same on every plan. */
export const useMeasureSettings = create<SettingsState>()(
  persist((set) => ({ ...DEFAULT_MEASURE_SETTINGS, patch: (p) => set(p) }), {
    name: 'housey-measure',
    storage: createJSONStorage(() => storage),
    partialize: (s): MeasureSettings => ({
      wallLengths: s.wallLengths,
      roomAreas: s.roomAreas,
      walkway: s.walkway,
    }),
    merge: (saved, current) => ({ ...current, ...readMeasureSettings(saved) }),
  }),
);
storage.bind(() => void useMeasureSettings.persist.rehydrate());
