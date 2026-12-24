import { useEffect } from 'react';
import { collisionWalls } from '@/features/plan-editor/domain/placement.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { escapeTaken } from '@/core/utils/escape-claim.utils';
import { useEditUi } from './edit.store';
import { activeLv } from './edit-level.service';
import { cloneItem, COPY_OFFSET, duplicateItem, liftItem, turnItem } from './item-ops.service';
import { ghostAt } from '@/features/plan-editor/domain/place.utils';
import { pickIndex } from '@/features/plan-editor/domain/pick-index.utils';
import { ARROW_DIRS, NUDGE, NUDGE_FAR, NUDGE_FINE, nudgeItem, nudgeMany } from './nudge.utils';
import {
  deleteSelection,
  duplicateSelection,
  groupSelection,
  liftSelection,
  turnSelection,
  ungroupSelection,
} from './multi-actions.service';
import { rotateSelection, TILT_STEP } from './tilt-actions.service';
import { selectedIds, setSelection } from './multi-select.store';

/** Ctrl or Cmd with a letter, in the several-pieces case: group, ungroup, select all, duplicate. Returns true when the key was taken. */
function modKeyMany(k: string, shift: boolean, e: KeyboardEvent): boolean {
  if (k === 'g') (e.preventDefault(), shift ? ungroupSelection() : groupSelection());
  else if (k === 'a') {
    e.preventDefault();
    setSelection(pickIndex.entries.filter((p) => !p.locked && !p.dot).map((p) => p.id)); // every piece of the level shown
  } else if (k === 'd' && selectedIds().length > 1) (e.preventDefault(), duplicateSelection());
  else return false;
  return true;
}

/**
 * Editing shortcuts of the furniture view. Window-level, ignored in text fields; the dashboard's own single-key hotkeys do not use these keys. Locked pieces ignore the keys that move, turn or lift.
 * With several pieces selected the same keys act on all of them (arrows, R, [ ], Page Up and Down, Delete asks first); Ctrl or Cmd+G groups, with Shift ungroups, +A selects the whole level.
 */
export default function useFurnitureKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof Element &&
        e.target.matches('input,textarea,select,[contenteditable]')
      )
        return;
      const s = useStore.getState();
      if (s.view !== 'furniture' || s.cinema) return;
      const ui = useEditUi.getState();
      const adding = s.tool.startsWith('add:');
      const mod = e.metaKey || e.ctrlKey;
      const sel = s.sel;
      const ids = selectedIds();
      const many = ids.length > 1;
      const item = sel?.type === 'item' ? s.plan.items.find((i) => i.id === sel.id) : undefined;
      const k = e.key.toLowerCase();

      if (ARROW_DIRS[e.key]) {
        if (!item) return;
        e.preventDefault();
        const step = mod ? NUDGE_FAR : e.shiftKey ? NUDGE_FINE : NUDGE;
        if (many) nudgeMany(ids, ARROW_DIRS[e.key], step);
        else if (!item.locked) nudgeItem(item, ARROW_DIRS[e.key], step);
        return;
      }
      if (mod) {
        if (k === 'z') (e.preventDefault(), e.shiftKey ? s.redo() : s.undo());
        else if (k === 'y') (e.preventDefault(), s.redo());
        else if (k === 'g' || k === 'a') modKeyMany(k, e.shiftKey, e);
        else if (k === 'd' && many) modKeyMany(k, e.shiftKey, e);
        else if (k === 'd' && item) {
          e.preventDefault();
          duplicateItem(item);
        } else if (k === 'c' && item) ui.set({ clip: item });
        else if (k === 'v' && ui.clip) {
          e.preventDefault();
          const c = ui.clip;
          const lv = activeLv();
          const at =
            ui.cursor &&
            ghostAt(
              c.kind,
              ui.cursor,
              c.rot,
              s.plan,
              lv.id,
              true,
              collisionWalls(s.plan, undefined, lv.id),
            );
          if (at && !at.blocked) cloneItem(c, at.x, at.y, at.rot);
          else cloneItem(c, c.x + COPY_OFFSET, c.y + COPY_OFFSET);
        }
        return;
      }
      // Shift+R pitches the selection 15 degrees (the top tips forward), Alt+R rolls it (to the right; with Shift too: to the left). While a piece is being placed Shift+R still turns the ghost.
      if ((e.code === 'KeyR' || k === 'r') && (e.altKey || e.shiftKey) && !adding) {
        if (item || many) {
          e.preventDefault();
          rotateSelection(
            e.altKey ? 'roll' : 'pitch',
            e.altKey && e.shiftKey ? -TILT_STEP : TILT_STEP,
          );
        }
        return;
      }
      if (e.altKey) return;

      if (e.key === 'Escape') {
        if (escapeTaken(e)) return; // a panel or dialog is open: its Esc comes first
        if (adding) {
          s.setTool('select');
          ui.set({ ghost: null, placeRot: 0 });
        } else if (s.sel) s.select(null);
        return;
      }
      const turn =
        k === 'r' ? (e.shiftKey ? -90 : 90) : e.key === '[' ? -15 : e.key === ']' ? 15 : 0;
      if (turn) {
        e.preventDefault();
        if (adding) {
          const placeRot = (ui.placeRot + turn + 360) % 360;
          ui.set({ placeRot, ghost: ui.ghost && { ...ui.ghost, rot: placeRot } });
        } else if (many) turnSelection(turn);
        else if (item) turnItem(item.id, turn);
        return;
      }
      if (!item) return;
      if (e.key === 'Delete' || e.key === 'Backspace') (e.preventDefault(), deleteSelection());
      else if (e.key === 'PageUp' || e.key === 'PageDown') {
        e.preventDefault();
        const dir = e.key === 'PageUp' ? 1 : -1;
        if (many) liftSelection(dir, e.shiftKey);
        else liftItem(item.id, dir, e.shiftKey);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
