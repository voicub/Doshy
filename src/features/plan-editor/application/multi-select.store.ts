// Select several pieces (Furniture mode). The plan store still holds one `sel` (the piece last clicked: its handles, outline and toolbar); this store holds the whole set when it is
// two or more, plus "Select several" (taps add and remove pieces: the touch way), and the rectangle being dragged. Never saved, never undone.
import { create } from 'zustand';
import { useStore } from '@/features/plans/application/plans.store';
import { expandGroups } from '@/features/plans/domain/item-groups.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { selectionIds } from '@/features/plan-editor/domain/multi-ops.utils';

/** The rectangle of a drag on empty floor (px inside the canvas box). */
export type Marquee = { x0: number; y0: number; x1: number; y1: number };

type MultiSel = {
  /** The selected pieces when they are two or more, else empty (one piece is the plan store's `sel`). */
  ids: readonly string[];
  /** "Select several" is on: a tap on a piece adds it or takes it out. */
  adding: boolean;
  marquee: Marquee | null;
  /** The delete question is open for the selection. */
  asking: boolean;
};

export const useMultiSel = create<MultiSel>(() => ({
  ids: [],
  adding: false,
  marquee: null,
  asking: false,
}));

const set = useMultiSel.setState;
let internal = false; // our own `select` calls: any other change of the plan store's selection collapses the set

/** The pieces that are selected now (one or several), read outside a render. */
export const selectedIds = (): readonly string[] =>
  selectionIds(useStore.getState().sel, useMultiSel.getState().ids);

/** Select exactly these pieces (the last one is the one with the handles). Two or more make a multi selection; one is a plain selection; none clears. */
export function setSelection(ids: readonly string[]) {
  const s = useStore.getState();
  const want = [...new Set(ids)].filter((id) => s.plan.items.some((i) => i.id === id));
  const last = want.at(-1);
  internal = true;
  try {
    if (!last) s.select(null);
    else s.select({ type: 'item', id: last });
  } finally {
    internal = false;
  }
  const kept = last && useStore.getState().sel?.id === last;
  set({ ids: kept && want.length > 1 ? want : [], asking: false });
}

/** A click on a piece: it and the rest of its group, if it is in one. */
export function selectWithGroup(id: string) {
  setSelection(expandGroups(useStore.getState().plan, [id]));
}

/** Shift, Ctrl or Cmd click, or a tap while "Select several" is on: take the piece's whole group in, or out when it is already in. */
export function toggleInSelection(id: string) {
  const now = selectedIds();
  const plan = useStore.getState().plan;
  const group = expandGroups(plan, [id]);
  const out = now.includes(id);
  setSelection(out ? now.filter((n) => !group.includes(n)) : [...now, ...group]);
}

/** Select the pieces of one level only: the picked ones (a rectangle) joined to what is already selected when `add`. */
export function selectMany(ids: readonly string[], add: boolean) {
  const plan = useStore.getState().plan;
  const all = expandGroups(plan, add ? [...selectedIds(), ...ids] : ids);
  setSelection(all);
}

export function setAdding(adding: boolean) {
  set({ adding });
}

export const setMarquee = (marquee: Marquee | null) => set({ marquee });
export const askDelete = (asking: boolean) => set({ asking });

const exists = (plan: Plan, id: string) => plan.items.some((i) => i.id === id);

useStore.subscribe((s, p) => {
  const m = useMultiSel.getState();
  if (!m.ids.length && !m.asking && !m.adding) return;
  if (s.view !== 'furniture' && m.adding) set({ adding: false });
  if (s.sel !== p.sel && !internal) {
    if (m.ids.length || m.asking) set({ ids: [], asking: false });
    return;
  }
  if (s.plan === p.plan || !m.ids.length) return;
  const left = m.ids.filter((id) => exists(s.plan, id)); // undone, deleted or dissolved elsewhere
  if (left.length !== m.ids.length)
    set(left.length > 1 ? { ids: left } : { ids: [], asking: false });
});
