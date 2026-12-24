'use client';
import { useMemo } from 'react';
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  ArrowLineDownIcon,
  ArrowLineUpIcon,
  CopyIcon,
  LinkSimpleBreakIcon,
  LinkSimpleIcon,
  LockSimpleIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import HudPanel from '@/core/components/ui/hud-panel';
import NumField from '@/core/components/ui/num-field';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { closeInspector } from '@/features/plan-editor/application/close-inspector.utils';
import {
  deleteSelection,
  duplicateSelection,
  groupSelection,
  liftSelection,
  putSelectionOnDesk,
  setSelectionElev,
  turnSelection,
  ungroupSelection,
} from '@/features/plan-editor/application/multi-actions.service';
import { setSelection, useMultiSel } from '@/features/plan-editor/application/multi-select.store';
import { putOnDesk } from '@/features/plan-editor/domain/multi-ops.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { Group } from './inspector-shared';
import './multi-inspector.css';

const LIST_MAX = 40; // the piece list shows this many; the rest are counted

/** One tap, one change: the button row of an action that has an icon and a word. */
function Act({
  label,
  icon: Ico,
  onClick,
  disabled,
  danger,
  title,
}: {
  label: string;
  icon: typeof TrashIcon;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      className={`btn multi-act${danger ? ' danger' : ''}`}
      disabled={disabled}
      title={title}
      onClick={onClick}
    >
      <Ico size={14} aria-hidden /> {label}
    </button>
  );
}

/**
 * Several pieces are selected (a Shift click, a rectangle, "Select several", or one click on a group): move them with the nudge pad or by dragging, turn them about their middle, put them
 * at a height, group them, copy them, delete them. Everything here is one undo step; locked pieces stay where they are.
 */
export default function MultiInspector() {
  const ids = useMultiSel((s) => s.ids);
  const items = useStore((s) => s.plan.items);
  const plan = useStore((s) => s.plan);
  const chosen = useMemo(() => items.filter((i) => ids.includes(i.id)), [items, ids]);
  const stats = useMemo(() => {
    const groups = new Set(chosen.map((i) => i.group));
    const any = [...groups].some(Boolean);
    const elevs = new Set(chosen.map((i) => i.elev ?? 0));
    return {
      grouped: any,
      oneGroup: any && groups.size === 1 && chosen.every((i) => i.group),
      locked: chosen.filter((i) => i.locked).length,
      elev: chosen[0]?.elev ?? 0,
      mixed: elevs.size > 1,
      desk: putOnDesk(plan, ids) !== null,
    };
  }, [chosen, plan, ids]);
  if (chosen.length < 2) return null;
  return (
    <HudPanel
      title="Several pieces"
      meta={`${chosen.length} selected`}
      onClose={closeInspector}
      className="inspector multi-ins"
    >
      <h3 className="hud-name">{chosen.length} pieces</h3>
      {stats.locked > 0 && (
        <p className="hint">
          <LockSimpleIcon size={12} aria-hidden /> {stats.locked} locked, they stay where they are.
        </p>
      )}
      <Group label="Group" className="multi-group">
        <p className="hint">
          {stats.oneGroup
            ? 'These pieces are one group: a click selects them all, and they move, turn and are deleted together. Double click one to pick it alone.'
            : 'Group them so a click selects them all. A group with a height adjustable desk rises and falls with it.'}
        </p>
        <div className="multi-row">
          <Act
            label="Group"
            icon={LinkSimpleIcon}
            title="Ctrl or Cmd+G"
            disabled={stats.oneGroup}
            onClick={() => groupSelection()}
          />
          <Act
            label="Ungroup"
            icon={LinkSimpleBreakIcon}
            title="Ctrl or Cmd+Shift+G"
            disabled={!stats.grouped}
            onClick={() => ungroupSelection()}
          />
        </div>
      </Group>
      <Group label="Move and turn" className="multi-turn">
        <p className="hint">
          Drag one of them or use the arrows to move all; they keep their distances.
        </p>
        <div className="multi-row">
          <Act
            label="Turn left"
            icon={ArrowCounterClockwiseIcon}
            title="Shift+R"
            onClick={() => turnSelection(-90)}
          />
          <Act
            label="Turn right"
            icon={ArrowClockwiseIcon}
            title="R"
            onClick={() => turnSelection(90)}
          />
          <button type="button" className="btn multi-act" onClick={() => turnSelection(-15)}>
            -15°
          </button>
          <button type="button" className="btn multi-act" onClick={() => turnSelection(15)}>
            +15°
          </button>
        </div>
      </Group>
      <Group label="Height" className="multi-elev">
        <NumField
          label="Set all to"
          unit="m"
          value={stats.elev}
          min={0}
          step={0.05}
          live={false}
          onChange={setSelectionElev}
        />
        {stats.mixed && <small className="field-note">Their heights differ now.</small>}
        <div className="multi-row">
          <Act
            label="Lower 5 cm"
            icon={ArrowLineDownIcon}
            onClick={() => liftSelection(-1, false)}
          />
          <Act label="Raise 5 cm" icon={ArrowLineUpIcon} onClick={() => liftSelection(1, false)} />
        </div>
        {stats.desk && (
          <div className="multi-row">
            <button type="button" className="btn multi-act" onClick={() => putSelectionOnDesk()}>
              Put on desk
            </button>
            <p className="hint">
              Sets the others on the top of the height adjustable desk and groups them with it, so
              they rise and fall with it.
            </p>
          </div>
        )}
      </Group>
      <Group label="Pieces" className="multi-list">
        <ul>
          {chosen.slice(0, LIST_MAX).map((i) => (
            <li key={i.id}>
              <span>
                {CATALOG[i.kind]?.label ?? i.kind}
                {i.group ? <small> grouped</small> : null}
              </span>
              <button
                type="button"
                className="btn multi-only"
                title="Select this piece alone"
                aria-label={`Select only ${CATALOG[i.kind]?.label ?? i.kind}`}
                onClick={() => setSelection([i.id])}
              >
                Only this
              </button>
            </li>
          ))}
        </ul>
        {chosen.length > LIST_MAX && <small>and {chosen.length - LIST_MAX} more</small>}
      </Group>
      <div className="multi-row">
        <Act label="Duplicate" icon={CopyIcon} title="Ctrl or Cmd+D" onClick={duplicateSelection} />
        <Act label="Delete" icon={TrashIcon} danger title="Delete" onClick={deleteSelection} />
      </div>
    </HudPanel>
  );
}
