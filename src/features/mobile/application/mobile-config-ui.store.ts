import { create } from 'zustand';
import { onGuestPage } from '@/core/lib/guest-mode.utils';

/**
 * What the mobile-dashboard configurator opens on: the list, a new-dashboard chooser, the editor of dashboard `id`, or the in-place edit mode that turns the
 * viewer `/m/<id>` itself into an editable canvas.
 */
export type MobileConfigIntent =
  { do: 'list' } | { do: 'new' } | { do: 'edit'; id: number } | { do: 'inplace'; id: number };

type MobileConfigUi = {
  intent: MobileConfigIntent | null;
  /** True while the in-place edit mode is open (the viewer then draws the store's draft). Always `intent?.do === 'inplace'`. */
  inPlace: boolean;
  /** Counts each request so asking for the same view twice remounts it. */
  n: number;
  show: (intent?: MobileConfigIntent) => void;
  close: () => void;
};

/** Open/close state of the configurator overlay (MobileConfigHost). A guest link never opens it: it is an editor of the owner's data. */
export const useMobileConfigUi = create<MobileConfigUi>()((set) => ({
  intent: null,
  inPlace: false,
  n: 0,
  show: (intent = { do: 'list' }) =>
    set((s) => (onGuestPage() ? s : { intent, inPlace: intent.do === 'inplace', n: s.n + 1 })),
  close: () => set({ intent: null, inPlace: false }),
}));
