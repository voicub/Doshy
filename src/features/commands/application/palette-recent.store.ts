import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { pushRecent } from '@/features/commands/domain/command-start.utils';

/** The ids of the last commands run from the palette, newest first, kept on this device only. */
export const usePaletteRecent = create<{ ids: string[]; push: (id: string) => void }>()(
  persist((set) => ({ ids: [], push: (id) => set((s) => ({ ids: pushRecent(s.ids, id) })) }), {
    name: 'doshy.palette.recent',
    storage: createJSONStorage(() => localStorage),
    partialize: (s) => ({ ids: s.ids }),
    // a hand-edited value must not break the list
    merge: (persisted, current) => {
      const ids: unknown = (persisted as { ids?: unknown } | null)?.ids;
      return {
        ...current,
        ids: Array.isArray(ids)
          ? ids.filter((x): x is string => typeof x === 'string').slice(0, 5)
          : [],
      };
    },
  }),
);
