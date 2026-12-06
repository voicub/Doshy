// The Layers sheet of the Live view: open or not, and on which tab. Nothing is persisted.
import { create } from 'zustand';

/** Overlay: what the house is painted with. Time: the history bar. Events: what happened in a room or device. */
export type LayersTab = 'overlay' | 'time' | 'events';
export const LAYERS_TABS: readonly LayersTab[] = ['overlay', 'time', 'events'];
export const TAB_LABEL: Record<LayersTab, string> = {
  overlay: 'Overlay',
  time: 'Time',
  events: 'Events',
};

type State = {
  open: boolean;
  tab: LayersTab;
  /** Open the sheet, on `tab` when given, else where it was last. */
  show: (tab?: LayersTab) => void;
  close: () => void;
  /** The pill and the tools: a second press on the same tab closes the sheet. */
  toggle: (tab?: LayersTab) => void;
  setTab: (tab: LayersTab) => void;
};

export const useLayersUi = create<State>()((set, get) => ({
  open: false,
  tab: 'overlay',
  show: (tab) => set((s) => ({ open: true, tab: tab ?? s.tab })),
  close: () => set({ open: false }),
  toggle: (tab) => {
    const s = get();
    if (s.open && (tab === undefined || tab === s.tab)) set({ open: false });
    else set({ open: true, tab: tab ?? s.tab });
  },
  setTab: (tab) => set({ tab }),
}));
