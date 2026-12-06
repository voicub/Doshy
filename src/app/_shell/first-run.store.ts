import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** What this screen remembers about the first run checklist: the person closed it, and the Display settings were opened from it (so the theme step counts as done). Saved in this browser only. */
export const useFirstRun = create<{
  dismissed: boolean;
  themeSeen: boolean;
  dismiss: () => void;
  markTheme: () => void;
}>()(
  persist(
    (set) => ({
      dismissed: false,
      themeSeen: false,
      dismiss: () => set({ dismissed: true }),
      markTheme: () => set({ themeSeen: true }),
    }),
    {
      name: 'doshy-first-run',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ dismissed: s.dismissed, themeSeen: s.themeSeen }),
    },
  ),
);
