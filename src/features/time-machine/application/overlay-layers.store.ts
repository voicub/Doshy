// Which overlay layers are on, and how strong, remembered per plan (global setting `housey-overlay-layers`, one entry per plan id).
// Rules: at most one `analysis` layer is on at a time (turning one on turns the previous one off); the other groups stack.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { dbStorage } from '@/core/services/db/db-storage.utils';
import { isRecord } from '@/core/utils/guards.utils';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import { useOverlayRegistry, type OverlayGroup } from './overlay-layer.registry';

export type PlanLayers = {
  /** Ids of the layers that are on. */
  on: string[];
  /** 0.1..1, per layer id; missing = 0.8. */
  opacity: Record<string, number>;
};

export const DEFAULT_OPACITY = 0.8;
const MAX_PLANS = 40;
const MAX_LAYERS = 40;
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const NONE: PlanLayers = { on: [], opacity: {} };

type State = {
  byPlan: Record<string, PlanLayers>;
  /** Turn a layer on or off for a plan. An analysis layer replaces the other analysis layer. */
  toggle: (planId: number, layerId: string, group: OverlayGroup) => void;
  setOpacity: (planId: number, layerId: string, opacity: number) => void;
  /** Exactly this layer on (or none when null), the others off; every strength is kept. The Layers sheet shows one layer at a time. */
  select: (planId: number, layerId: string | null) => void;
  /** Everything off for a plan. */
  clear: (planId: number) => void;
};

const storage = dbStorage('housey-overlay-layers', 'settings', 0);

const groupOf = (id: string): OverlayGroup | undefined =>
  useOverlayRegistry.getState().layers.find((l) => l.id === id)?.group;

export const useOverlayLayers = create<State>()(
  persist(
    (set) => ({
      byPlan: {},
      toggle: (planId, layerId, group) =>
        set((s) => {
          const cur = s.byPlan[planId] ?? NONE;
          const wasOn = cur.on.includes(layerId);
          const keep = cur.on.filter(
            (id) => id !== layerId && (group !== 'analysis' || groupOf(id) !== 'analysis'),
          );
          const on = wasOn ? keep : [...keep, layerId];
          return { byPlan: { ...s.byPlan, [planId]: { ...cur, on } } };
        }),
      select: (planId, layerId) =>
        set((s) => {
          const cur = s.byPlan[planId] ?? NONE;
          return { byPlan: { ...s.byPlan, [planId]: { ...cur, on: layerId ? [layerId] : [] } } };
        }),
      setOpacity: (planId, layerId, opacity) =>
        set((s) => {
          const cur = s.byPlan[planId] ?? NONE;
          const v = Math.min(1, Math.max(0.1, opacity));
          return {
            byPlan: {
              ...s.byPlan,
              [planId]: { ...cur, opacity: { ...cur.opacity, [layerId]: v } },
            },
          };
        }),
      clear: (planId) => set((s) => ({ byPlan: { ...s.byPlan, [planId]: NONE } })),
    }),
    {
      name: 'housey-overlay-layers',
      storage: createJSONStorage(() => storage),
      partialize: (s) => ({ byPlan: s.byPlan }),
      // a stale or hand-edited value must not break the Live view: keep only well-formed entries
      merge: (persisted, current) => {
        const raw = isRecord(persisted) && isRecord(persisted.byPlan) ? persisted.byPlan : {};
        const byPlan: Record<string, PlanLayers> = {};
        for (const [pid, v] of Object.entries(raw).slice(0, MAX_PLANS)) {
          if (!isRecord(v)) continue;
          const on = Array.isArray(v.on)
            ? v.on
                .filter((x): x is string => typeof x === 'string' && ID.test(x))
                .slice(0, MAX_LAYERS)
            : [];
          const opacity: Record<string, number> = {};
          if (isRecord(v.opacity))
            for (const [k, o] of Object.entries(v.opacity).slice(0, MAX_LAYERS))
              if (ID.test(k) && typeof o === 'number' && Number.isFinite(o))
                opacity[k] = Math.min(1, Math.max(0.1, o));
          byPlan[pid] = { on, opacity };
        }
        return { ...current, byPlan };
      },
    },
  ),
);
storage.bind(() => void useOverlayLayers.persist.rehydrate());

/** The layer choices of the plan on screen. */
export function usePlanLayers(): PlanLayers {
  const id = useActivePlan((s) => s.id);
  return useOverlayLayers((s) => (id ? s.byPlan[id] : undefined)) ?? NONE;
}
