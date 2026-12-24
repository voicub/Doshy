// What the "Select several" panel, its keys and the rail do to the selected pieces. Each is one plan change, so one undo step. Locked pieces stay where they are (see multi-ops.utils.ts).
import { groupItems, ungroupAll } from '@/features/plans/domain/item-groups.utils';
import { useStore } from '@/features/plans/application/plans.store';
import {
  duplicateItems,
  liftItemsBy,
  putOnDesk,
  removeItems,
  setItemsElev,
  turnItemsBy,
} from '@/features/plan-editor/domain/multi-ops.utils';
import { COPY_OFFSET } from './item-ops.service';
import { askDelete, selectedIds, setSelection } from './multi-select.store';

export const LIFT_STEP = 0.05;
export const LIFT_STEP_FINE = 0.01;

/** Group the selected pieces (two or more of them): they select, move, turn and delete together from now on. False when they cannot be grouped. */
export function groupSelection(): boolean {
  const ids = selectedIds();
  const s = useStore.getState();
  const next = ids.length > 1 ? groupItems(s.plan, ids) : null;
  if (!next || next === s.plan) return false;
  s.editPlan(() => next);
  return true;
}

/** Take the selected pieces apart: every group they are in is dissolved. */
export function ungroupSelection(): boolean {
  const s = useStore.getState();
  const before = s.plan;
  s.editPlan((p) => ungroupAll(p, selectedIds()));
  return useStore.getState().plan !== before;
}

/** Turn the selection `deg` degrees about its middle. */
export function turnSelection(deg: number) {
  const ids = selectedIds();
  useStore.getState().editPlan((p) => turnItemsBy(p, ids, deg));
}

/** Raise (dir 1) or lower (-1) the selection by 5 cm, 1 cm when `fine`. */
export function liftSelection(dir: 1 | -1, fine: boolean) {
  const ids = selectedIds();
  const d = dir * (fine ? LIFT_STEP_FINE : LIFT_STEP);
  useStore.getState().editPlan((p) => liftItemsBy(p, ids, d));
}

/** Put every selected piece at `elev` metres above its floor. */
export function setSelectionElev(elev: number) {
  const ids = selectedIds();
  useStore.getState().editPlan((p) => setItemsElev(p, ids, elev));
}

/** Copy the selection a little aside and select the copies. */
export function duplicateSelection() {
  const ids = selectedIds();
  const s = useStore.getState();
  const r = duplicateItems(s.plan, ids, COPY_OFFSET, COPY_OFFSET);
  if (r.plan === s.plan) return;
  s.editPlan(() => r.plan);
  setSelection(r.ids);
}

/** Ask before removing several pieces (a single one goes at once, like a single delete). */
export function deleteSelection() {
  const ids = selectedIds();
  if (ids.length > 1) askDelete(true);
  else if (ids.length === 1) useStore.getState().remove('item', ids[0]);
}

/** The answer Yes of the delete question: remove the selection in one step. */
export function confirmDeleteSelection() {
  const ids = selectedIds();
  const s = useStore.getState();
  askDelete(false);
  s.editPlan((p) => removeItems(p, ids));
  s.select(null);
}

/** Put the selection on the top of the height adjustable desk in it and group it with the desk. False when it holds no desk or nothing over it. */
export function putSelectionOnDesk(): boolean {
  const s = useStore.getState();
  const next = putOnDesk(s.plan, selectedIds());
  if (!next || next === s.plan) return false;
  s.editPlan(() => next);
  return true;
}

/** Lock every selected piece, or unlock them all when they are all locked already. */
export function lockSelection() {
  const ids = new Set(selectedIds());
  useStore.getState().editPlan((p) => {
    const lock = p.items.some((i) => ids.has(i.id) && !i.locked);
    return {
      ...p,
      items: p.items.map((i) => {
        if (!ids.has(i.id)) return i;
        const { locked: _locked, ...rest } = i;
        return lock ? { ...rest, locked: true } : rest;
      }),
    };
  });
}
