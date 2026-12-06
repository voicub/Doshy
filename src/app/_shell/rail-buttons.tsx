'use client';
import {
  ArrowUUpLeftIcon,
  ArrowUUpRightIcon,
  DotsThreeCircleIcon,
  type Icon,
} from '@phosphor-icons/react';
import { useEffect } from 'react';
import { useRailUi } from '@/features/plan-editor/application/rail-ui.store';
import {
  activeItem,
  shownItem,
  type RailGroup,
  type RailMode,
  type RailState,
} from '@/features/plan-editor/application/rail-groups.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { runTool } from '@/features/tools/application/run-tool.utils';
import { toolById } from '@/features/tools/application/tool-registry.store';
import type { ToolDef } from '@/features/tools/application/tool.model';
import { useToolHost } from './tool-shell.context';
import { useToolActive } from './tool-tile';

/** What opens a flyout: the group's id (or 'menu') and its button, which the flyout sits next to. */
export type OpenFlyout = (id: string, button: HTMLElement) => void;

/** Icon over label: the face of every rail button. */
function Face({
  icon: Ico,
  label,
  more,
}: {
  icon: Icon | ToolDef['icon'];
  label: string;
  more?: boolean;
}) {
  return (
    <>
      <Ico size={22} aria-hidden />
      <span className="tr-label">{label}</span>
      {more && <i className="tr-more" aria-hidden />}
    </>
  );
}

/** A group of one tool: a plain toggle that runs it. An optional group (Parts) is not there while its tool has nothing to act on. */
function ToolButton({ tool, group }: { tool: ToolDef; group: RailGroup }) {
  const { shell } = useToolHost();
  const on = useToolActive(tool);
  const disabled = tool.useDisabled?.() ?? false;
  if (group.optional && disabled) return null;
  return (
    <button
      type="button"
      className={`tr-btn${on ? ' on' : ''}`}
      data-rail=""
      data-group={group.id}
      aria-pressed={tool.panel || tool.useActive ? on : undefined}
      disabled={disabled}
      title={tool.hint}
      onClick={() => runTool(tool, shell, 'toggle')}
    >
      <Face icon={tool.icon} label={group.label} />
    </button>
  );
}

/** A group of several tools: its button shows the tool that is on, else the one used last, and opens the flyout with all of them. */
function GroupButton({
  group,
  mode,
  state,
  opened,
  onOpen,
}: {
  group: RailGroup;
  mode: RailMode;
  state: RailState;
  opened: boolean;
  onOpen: OpenFlyout;
}) {
  const key = `${mode}:${group.id}`;
  const last = useRailUi((s) => s.last[key]);
  const on = activeItem(group, state);
  const shown = toolById(shownItem(group, state, { [group.id]: last }).id);
  useEffect(() => {
    if (on) useRailUi.getState().remember(key, on.id);
  }, [key, on]);
  if (!shown) return null;
  return (
    <button
      type="button"
      className={`tr-btn${on ? ' on' : ''}`}
      data-rail=""
      data-group={group.id}
      aria-haspopup="menu"
      aria-expanded={opened}
      aria-label={on && toolById(on.id) ? `${group.label}: ${toolById(on.id)?.label}` : group.label}
      title={shown.hint}
      onClick={(e) => onOpen(group.id, e.currentTarget)}
    >
      <Face icon={shown.icon} label={group.label} more />
    </button>
  );
}

/** One button of the rail for a group: a toggle when the group has one tool, else the button of a flyout. A tool that is not registered leaves no hole. */
export function RailGroupButton(p: {
  group: RailGroup;
  mode: RailMode;
  state: RailState;
  opened: boolean;
  onOpen: OpenFlyout;
}) {
  const only = p.group.items.length === 1 ? toolById(p.group.items[0].id) : undefined;
  return only ? <ToolButton tool={only} group={p.group} /> : <GroupButton {...p} />;
}

/** Undo and redo, on the layouts whose mode bar does not carry them. */
export function HistoryButtons() {
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  return (
    <>
      <button
        type="button"
        className="tr-btn"
        data-rail=""
        disabled={!canUndo}
        onClick={() => useStore.getState().undo()}
      >
        <Face icon={ArrowUUpLeftIcon} label="Undo" />
      </button>
      <button
        type="button"
        className="tr-btn"
        data-rail=""
        disabled={!canRedo}
        onClick={() => useStore.getState().redo()}
      >
        <Face icon={ArrowUUpRightIcon} label="Redo" />
      </button>
    </>
  );
}

/** The kebab of Plan mode: building and levels, surroundings, sunlight, trace, sync and the file actions. */
export function PlanMenuButton({ opened, onOpen }: { opened: boolean; onOpen: OpenFlyout }) {
  return (
    <button
      type="button"
      className={`tr-btn${opened ? ' on' : ''}`}
      data-rail=""
      data-group="menu"
      aria-haspopup="menu"
      aria-expanded={opened}
      aria-label="Plan menu"
      title="Building and levels, surroundings, sunlight, trace image, sync, templates, export and import"
      onClick={(e) => onOpen('menu', e.currentTarget)}
    >
      <Face icon={DotsThreeCircleIcon} label="Plan" />
    </button>
  );
}
