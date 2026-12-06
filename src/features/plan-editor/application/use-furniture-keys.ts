import { useEffect } from 'react';
import { collisionWalls } from '@/features/plan-editor/domain/placement.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { escapeTaken } from '@/core/utils/escape-claim.utils';
import { useEditUi } from './edit.store';
import { activeLv } from './edit-level.service';
import { cloneItem, COPY_OFFSET, duplicateItem, liftItem, turnItem } from './item-ops.service';
import { ghostAt } from '@/features/plan-editor/domain/place.utils';
import { ARROW_DIRS, NUDGE, NUDGE_FAR, NUDGE_FINE, nudgeItem } from './nudge.utils';

/** Editing shortcuts of the furniture view. Window-level, ignored in text fields; the dashboard's own single-key hotkeys do not use these keys. Locked pieces ignore the keys that move, turn or lift. */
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
      const item = sel?.type === 'item' ? s.plan.items.find((i) => i.id === sel.id) : undefined;
      const k = e.key.toLowerCase();

      if (ARROW_DIRS[e.key]) {
        if (!item) return;
        e.preventDefault();
        if (item.locked) return;
        nudgeItem(item, ARROW_DIRS[e.key], mod ? NUDGE_FAR : e.shiftKey ? NUDGE_FINE : NUDGE);
        return;
      }
      if (mod) {
        if (k === 'z') (e.preventDefault(), e.shiftKey ? s.redo() : s.undo());
        else if (k === 'y') (e.preventDefault(), s.redo());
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
        } else if (item) turnItem(item.id, turn);
        return;
      }
      if (!item) return;
      if (e.key === 'Delete' || e.key === 'Backspace')
        (e.preventDefault(), s.remove('item', item.id));
      else if (e.key === 'PageUp' || e.key === 'PageDown') {
        e.preventDefault();
        liftItem(item.id, e.key === 'PageUp' ? 1 : -1, e.shiftKey);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
