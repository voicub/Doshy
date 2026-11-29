import { create } from 'zustand';
import { uid } from '@/core/utils/uid.utils';
import type { Area, MeasureMode } from '@/features/measure/domain/measure.model';
import { keepNewest, type Measure } from '@/features/measure/domain/measure.utils';
import type { Pt } from '@/features/plans/domain/plan.model';

type Session = {
  mode: MeasureMode;
  /** First point of the distance being measured. */
  first: Pt | null;
  /** Kept distances and areas, newest first. */
  measures: Measure[];
  areas: Area[];
  /** Points of the area being drawn. */
  draft: Pt[];
  /** The room whose numbers the bar shows (Room mode). */
  roomId: string | null;
  set: (p: Partial<Omit<Session, 'set' | 'clear'>>) => void;
  /** Forget what is half done (not the kept measures). */
  clear: () => void;
};

/** What the Measure tool remembers while the page is open. Nothing here is saved in the plan. */
export const useMeasureUi = create<Session>((set) => ({
  mode: 'distance',
  first: null,
  measures: [],
  areas: [],
  draft: [],
  roomId: null,
  set: (p) => set(p),
  clear: () => set({ first: null, draft: [], roomId: null }),
}));

/** Closes the polygon being drawn (3 points at least) into a kept area. */
export function closeArea(level: string): void {
  const ui = useMeasureUi.getState();
  if (ui.draft.length < 3) return;
  ui.set({ draft: [], areas: keepNewest(ui.areas, { id: uid(), level, pts: ui.draft }) });
}
