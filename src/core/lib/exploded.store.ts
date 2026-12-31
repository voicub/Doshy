// The exploded view's state: view only, never part of the plan. `amount` is where the slider is (0 = assembled); the picture eases to it (src/features/scene3d/domain/exploded.runtime.ts).
// Only the mode and the last non-zero amount are remembered, per device (localStorage); the house always starts assembled.
import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { EXPLODED_DEFAULTS, clampAmount, cleanExploded, type ExplodedMode } from './exploded.utils';

type ExplodedState = {
  /** Slider value, 0..1. */
  amount: number;
  mode: ExplodedMode;
  /** The amount the button opens to. */
  last: number;
  /** The level id (Levels) or the layer id (Layers) shown alone, the rest hidden; null = everything. */
  focus: string | null;
  /** Published by the driver: the picture is not fully assembled (it is still easing back after `amount` reached 0). Not remembered. */
  shown: boolean;
  setAmount: (amount: number) => void;
  setMode: (mode: ExplodedMode) => void;
  toggle: () => void;
  setFocus: (focus: string | null) => void;
  setShown: (shown: boolean) => void;
};

const memory = new Map<string, string>();
/** This device's storage, or a map in memory where there is none (a server render, a test): the state then just lives as long as the page. */
function deviceStorage(): StateStorage {
  if (typeof localStorage?.setItem === 'function') return localStorage;
  return {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => void memory.set(k, v),
    removeItem: (k) => void memory.delete(k),
  };
}

export const useExploded = create<ExplodedState>()(
  persist(
    (set, get) => ({
      amount: 0,
      ...EXPLODED_DEFAULTS,
      focus: null,
      shown: false,
      setAmount: (v) => {
        const amount = clampAmount(v);
        set({ amount, ...(amount > 0 ? { last: amount } : { focus: null }) });
      },
      setMode: (mode) => set({ mode, focus: null }),
      toggle: () => get().setAmount(get().amount > 0 ? 0 : get().last),
      setFocus: (focus) => set((s) => ({ focus: s.focus === focus ? null : focus })),
      setShown: (shown) => set({ shown }),
    }),
    {
      name: 'housey-exploded',
      version: 1,
      storage: createJSONStorage(deviceStorage),
      partialize: (s) => ({ mode: s.mode, last: s.last }),
      merge: (stored, current) => ({ ...current, ...cleanExploded(stored) }),
    },
  ),
);

/** True while anything of the house is lifted or still easing back: what the overlays that cannot follow a lifted level (power flows, pipes, pins), the editors and the walk read. */
export const useExplodedActive = (): boolean => useExploded((s) => s.amount > 0 || s.shown);

/** The same, read outside React (a frame callback, a hit test): never subscribes. */
export const explodedNow = (): boolean => {
  const s = useExploded.getState();
  return s.amount > 0 || s.shown;
};
