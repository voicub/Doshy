'use client';
import { DiamondIcon } from '@phosphor-icons/react';
import { runTool } from '@/features/tools/application/run-tool.utils';
import type { ToolDef } from '@/features/tools/application/tool.model';
import { useToolHost } from './tool-shell.context';

/** Whether a tool's panel is open, from its own hook or from the shell. */
export function useToolActive(tool: ToolDef): boolean {
  const { shell } = useToolHost();
  const own = tool.useActive?.() ?? false;
  return tool.panel ? shell.isOpen(tool.panel) : own;
}

/** One tile of the Tools sheet: icon over label. In pin mode a tap pins or unpins instead of opening (named "Pin <tool>" and pressed while pinned: a name that flips with the state would be read twice); a right click or a long press pins anywhere. */
export function ToolTile({
  tool,
  pinned,
  pinMode,
  onPin,
  onDone,
}: {
  tool: ToolDef;
  pinned: boolean;
  pinMode: boolean;
  onPin: () => void;
  /** After the tool ran: the sheet closes. */
  onDone: () => void;
}) {
  const { shell } = useToolHost();
  const active = useToolActive(tool);
  const disabled = tool.useDisabled?.() ?? false;
  const badge = tool.useBadge?.() ?? 0;
  const Icon = tool.icon;
  const toggles = !!tool.panel || !!tool.useActive;
  return (
    <button
      type="button"
      className={`ts-tile${active ? ' on' : ''}${pinMode ? ' pinmode' : ''}`}
      data-tool={tool.id}
      title={tool.hint}
      disabled={disabled && !pinMode}
      aria-pressed={pinMode ? pinned : toggles ? active : undefined}
      aria-label={pinMode ? `Pin ${tool.label}` : undefined}
      onContextMenu={(e) => {
        e.preventDefault();
        onPin();
      }}
      onClick={() => {
        if (pinMode) return onPin();
        runTool(tool, shell, 'toggle');
        onDone();
      }}
    >
      <Icon size={24} />
      <span className="ts-label">{tool.label}</span>
      {badge > 0 && <span className="ts-badge">{badge}</span>}
      {tool.hotkey && <kbd className="ts-key">{tool.hotkey}</kbd>}
      {pinned && <DiamondIcon className="ts-star" size={10} weight="fill" aria-hidden />}
    </button>
  );
}
