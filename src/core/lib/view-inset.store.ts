import { create } from 'zustand';
import { mergeInsets, NO_INSETS, sameInsets, type Box, type Insets } from './view-inset.utils';

/** The parts of the canvas that panels (sheets) cover on compact screens: each open panel reports its own, `ViewInset` (editors) and `LiveInset` (Live) keep the scene in what is left. Not part of the plan, never saved. */
type InsetStore = {
  reports: Record<string, Insets>;
  /** The visible part of the canvas (px) while `ViewInset` is steering the picture; null otherwise. */
  free: Box | null;
  report: (id: string, i: Insets) => void;
  clear: (id: string) => void;
  setFree: (f: Box | null) => void;
};

export const useInsets = create<InsetStore>((set) => ({
  reports: {},
  free: null,
  // the same numbers again (a sheet's ResizeObserver, resize and slide-in timer all report) change nothing: no new `reports`, so the canvas is neither re-rendered nor redrawn
  report: (id, i) =>
    set((s) =>
      s.reports[id] && sameInsets(s.reports[id], i) ? s : { reports: { ...s.reports, [id]: i } },
    ),
  clear: (id) =>
    set((s) => {
      if (!(id in s.reports)) return s;
      const { [id]: _gone, ...rest } = s.reports;
      return { reports: rest };
    }),
  setFree: (free) => set({ free }),
}));

/** What the open panels cover together. */
export const panelInsets = (reports: Record<string, Insets>): Insets =>
  mergeInsets(Object.values(reports).concat(NO_INSETS));
