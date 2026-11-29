// What the owner chose about time, weather, season, holiday and wind: stored in the database with the plan (the settings kind), so every device of the home shows the same sky.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { isRecord } from '@/core/utils/guards.utils';
import { dbStorage } from '@/core/services/db/db-storage.utils';
import type { SkyPins } from '@/features/sky/domain/live-sky.utils';
import type { EasterRite, HolidayId, Season } from '@/features/vegetation/domain/season.utils';
import { migrateSky, type SkySettingsData } from '@/features/sky/domain/sky-settings.model';
import type { WeatherKind } from '@/features/sky/domain/sky.utils';

export type SkySettings = SkySettingsData & {
  setTimeMode: (m: 'auto' | 'manual') => void;
  setWeatherMode: (m: 'auto' | WeatherKind) => void;
  setWeatherEntity: (id: string) => void;
  setSeasonMode: (m: 'auto' | Season) => void;
  setHolidayMode: (m: 'auto' | 'none' | HolidayId) => void;
  setEasterRite: (r: EasterRite) => void;
  setWindMode: (m: 'auto' | 'manual') => void;
  /** Set the manual wind (speed in m/s and/or the bearing it blows from) and switch to manual. */
  setWind: (p: { windSpeed?: number; windFrom?: number }) => void;
  setLastPins: (p: SkyPins | null) => void;
};

const SKY_VERSION = 3;
const storage = dbStorage('housey-sky', 'settings', SKY_VERSION);

export const useSkySettings = create<SkySettings>()(
  persist(
    (set) => ({
      timeMode: 'auto',
      weatherMode: 'auto',
      weatherEntity: 'auto',
      seasonMode: 'auto',
      holidayMode: 'auto',
      easterRite: 'orthodox',
      windMode: 'auto',
      windSpeed: 4,
      windFrom: 270,
      lastPins: null,
      setTimeMode: (timeMode) => set({ timeMode }),
      setWeatherMode: (weatherMode) => set({ weatherMode }),
      setWeatherEntity: (weatherEntity) => set({ weatherEntity }),
      setSeasonMode: (seasonMode) => set({ seasonMode }),
      setHolidayMode: (holidayMode) => set({ holidayMode }),
      setEasterRite: (easterRite) => set({ easterRite }),
      setWindMode: (windMode) => set({ windMode }),
      setWind: (p) => set({ windMode: 'manual', ...p }),
      setLastPins: (lastPins) => set({ lastPins }),
    }),
    {
      name: 'housey-sky',
      version: SKY_VERSION,
      storage: createJSONStorage(() => storage),
      // the stored version stays 3: settings saved before the weather entity and the pins existed simply lack them and get the defaults, whatever is stored is validated field by field
      partialize: (s): SkySettingsData => ({
        timeMode: s.timeMode,
        weatherMode: s.weatherMode,
        weatherEntity: s.weatherEntity,
        seasonMode: s.seasonMode,
        holidayMode: s.holidayMode,
        easterRite: s.easterRite,
        windMode: s.windMode,
        windSpeed: s.windSpeed,
        windFrom: s.windFrom,
        lastPins: s.lastPins,
      }),
      migrate: migrateSky,
      merge: (saved, current) => (isRecord(saved) ? { ...current, ...migrateSky(saved) } : current),
    },
  ),
);
storage.bind(() => void useSkySettings.persist.rehydrate());
