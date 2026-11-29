import { create } from 'zustand';
import { onGuestPage } from '@/core/lib/guest-mode.utils';

/** What the mobile-dashboard configurator opens on: the list, a new-dashboard chooser, or the editor of dashboard `id`. */
export type MobileConfigIntent = { do: 'list' } | { do: 'new' } | { do: 'edit'; id: number };

type MobileConfigUi = {
  intent: MobileConfigIntent | null;
  /** Counts each request so asking for the same view twice remounts it. */
  n: number;
  show: (intent?: MobileConfigIntent) => void;
  close: () => void;
};

/** Open/close state of the configurator overlay (MobileConfigHost). A guest link never opens it: it is an editor of the owner's data. */
export const useMobileConfigUi = create<MobileConfigUi>()((set) => ({
  intent: null,
  n: 0,
  show: (intent = { do: 'list' }) => set((s) => (onGuestPage() ? s : { intent, n: s.n + 1 })),
  close: () => set({ intent: null }),
}));
