'use client';
import { useMemo } from 'react';
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  CopyIcon,
  LinkSimpleIcon,
  LinkSimpleBreakIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { useStore } from '@/features/plans/application/plans.store';
import {
  deleteSelection,
  duplicateSelection,
  groupSelection,
  turnSelection,
  ungroupSelection,
} from '@/features/plan-editor/application/multi-actions.service';
import { useMultiSel } from '@/features/plan-editor/application/multi-select.store';

/** The buttons of the quick toolbar while several pieces are selected: turn them together, group, ungroup, duplicate, delete. */
export default function MultiQuickGroups() {
  const ids = useMultiSel((s) => s.ids);
  const items = useStore((s) => s.plan.items);
  const { grouped, oneGroup } = useMemo(() => {
    const groups = new Set(items.filter((i) => ids.includes(i.id)).map((i) => i.group));
    const any = [...groups].some(Boolean);
    return { grouped: any, oneGroup: any && groups.size === 1 };
  }, [items, ids]);
  return (
    <>
      <div className="quick-grp" role="group" aria-label="Turn together">
        <button
          type="button"
          className="quick-btn"
          title="Turn the pieces a quarter left"
          aria-label="Turn the selected pieces 90 degrees anticlockwise"
          onClick={() => turnSelection(-90)}
        >
          <ArrowCounterClockwiseIcon size={16} aria-hidden />
        </button>
        <button
          type="button"
          className="quick-btn"
          title="Turn the pieces a quarter right"
          aria-label="Turn the selected pieces 90 degrees clockwise"
          onClick={() => turnSelection(90)}
        >
          <ArrowClockwiseIcon size={16} aria-hidden />
        </button>
      </div>
      <div className="quick-grp" role="group" aria-label="Pieces">
        <button
          type="button"
          className="quick-btn"
          disabled={oneGroup}
          title="Group (Ctrl or Cmd+G)"
          aria-label="Group the selected pieces"
          onClick={() => groupSelection()}
        >
          <LinkSimpleIcon size={16} aria-hidden />
        </button>
        <button
          type="button"
          className="quick-btn"
          disabled={!grouped}
          title="Ungroup (Ctrl or Cmd+Shift+G)"
          aria-label="Ungroup the selected pieces"
          onClick={() => ungroupSelection()}
        >
          <LinkSimpleBreakIcon size={16} aria-hidden />
        </button>
        <button
          type="button"
          className="quick-btn"
          title="Duplicate"
          aria-label="Duplicate the selected pieces"
          onClick={() => duplicateSelection()}
        >
          <CopyIcon size={16} aria-hidden />
        </button>
        <button
          type="button"
          className="quick-btn danger"
          title="Remove"
          aria-label="Remove the selected pieces"
          onClick={() => deleteSelection()}
        >
          <TrashIcon size={16} aria-hidden />
        </button>
      </div>
    </>
  );
}
