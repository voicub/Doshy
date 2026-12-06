import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useToolRegistry } from '@/features/tools/application/tool-registry.store';
import { cleanPins, DEFAULT_PINS, togglePin } from '@/features/tools/application/tool-pins.utils';

/** This device's pinned tools, shown in the mode bar next to the modes. `ids` is null until the person changes them: the defaults of the screen class then apply. Saved in this browser only (a phone and a wall panel pin different things). */
export const useToolPins = create<{
  ids: string[] | null;
  /** Pin the tool or unpin it; `shown` is the list the person sees now. */
  toggle: (id: string, shown: readonly string[]) => void;
}>()(
  persist((set) => ({ ids: null, toggle: (id, shown) => set({ ids: togglePin(shown, id) }) }), {
    name: 'doshy-tool-pins',
    version: 1,
    storage: createJSONStorage(() => localStorage),
    partialize: (s) => ({ ids: s.ids }),
    merge: (stored, current) => ({
      ...current,
      ids: cleanPins(
        typeof stored === 'object' && stored !== null && 'ids' in stored ? stored.ids : null,
      ),
    }),
  }),
);

/** The pins to show: the person's list, or the defaults of the screen class. Ids of tools that no longer exist are skipped. */
export function usePinIds(compact: boolean): string[] {
  const ids = useToolPins((s) => s.ids);
  const known = useToolRegistry((s) => s.tools);
  const list = ids ?? DEFAULT_PINS[compact ? 'compact' : 'regular'];
  return list.filter((id) => known.some((t) => t.id === id));
}
