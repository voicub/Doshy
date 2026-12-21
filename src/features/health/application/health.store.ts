import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { dbStorage } from '@/core/services/db/db-storage.utils';
import { GOAL_MAX } from '@/features/health/domain/health-metrics.constants';
import {
  defaultHealthSettings,
  MAX_HR_RANGE,
  parseHealthSettings,
  type HealthSettings,
} from '@/features/health/domain/health-settings.model';
import type { MetricId, UnitSystem } from '@/features/health/domain/health.model';

type Actions = {
  setHideValues: (hide: boolean | null) => void;
  setUnits: (units: UnitSystem) => void;
  setActivityGlyphs: (on: boolean) => void;
  /** A person's own opt-out: false hides their health everywhere in Doshy. */
  setShow: (person: string, show: boolean) => void;
  /** A daily goal in base units; null or 0 goes back to the phone's goal or the default. */
  setGoal: (person: string, metric: MetricId, goal: number | null) => void;
  setMaxHr: (person: string, bpm: number | null) => void;
  /** An entity to use for a metric (`string`), "use nothing" (`null`) or the automatic choice (`undefined`). */
  setOverride: (person: string, metric: MetricId, entity: string | null | undefined) => void;
  /** Forget this person's mapping, goals and opt-out. */
  resetPerson: (person: string) => void;
  replace: (s: HealthSettings) => void;
};

const VERSION = 1;
const storage = dbStorage('housey-health', 'settings', VERSION);

/**
 * What the owner chose about health: configuration only (who shows, goals, which sensor is which, units, hiding values). No health value is ever stored: values are read live from
 * Home Assistant. Saved on this device with the other display settings; anything unreadable falls back to the defaults.
 */
export const useHealthSettings = create<HealthSettings & Actions>()(
  persist(
    (set, get) => {
      const person = (id: string) => get().people[id] ?? { show: true, goals: {} };
      return {
        ...defaultHealthSettings(),
        setHideValues: (hideValues) => set({ hideValues }),
        setUnits: (units) => set({ units }),
        setActivityGlyphs: (activityGlyphs) => set({ activityGlyphs }),
        setShow: (id, show) => set({ people: { ...get().people, [id]: { ...person(id), show } } }),
        setGoal: (id, metric, goal) => {
          const goals = { ...person(id).goals };
          const max = GOAL_MAX[metric];
          if (goal && max && goal > 0) goals[metric] = Math.min(goal, max);
          else delete goals[metric];
          set({ people: { ...get().people, [id]: { ...person(id), goals } } });
        },
        setMaxHr: (id, bpm) => {
          const { maxHr: _drop, ...rest } = person(id);
          const ok = bpm !== null && bpm >= MAX_HR_RANGE[0] && bpm <= MAX_HR_RANGE[1];
          set({
            people: { ...get().people, [id]: ok ? { ...rest, maxHr: Math.round(bpm) } : rest },
          });
        },
        setOverride: (id, metric, entity) => {
          const one = { ...(get().overrides[id] ?? {}) };
          if (entity === undefined) delete one[metric];
          else one[metric] = entity;
          const overrides = { ...get().overrides };
          if (Object.keys(one).length) overrides[id] = one;
          else delete overrides[id];
          set({ overrides });
        },
        resetPerson: (id) => {
          const people = { ...get().people };
          const overrides = { ...get().overrides };
          delete people[id];
          delete overrides[id];
          set({ people, overrides });
        },
        replace: (s) => set(parseHealthSettings(s)),
      };
    },
    {
      name: 'housey-health',
      version: VERSION,
      storage: createJSONStorage(() => storage),
      partialize: (s): HealthSettings => ({
        hideValues: s.hideValues,
        units: s.units,
        activityGlyphs: s.activityGlyphs,
        people: s.people,
        overrides: s.overrides,
      }),
      migrate: parseHealthSettings,
      merge: (persisted, current) => ({ ...current, ...parseHealthSettings(persisted) }),
    },
  ),
);
storage.bind(() => void useHealthSettings.persist.rehydrate());
