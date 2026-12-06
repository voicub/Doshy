'use client';
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { flyoutPosition } from '@/features/plan-editor/application/flyout-position.utils';
import { runTool } from '@/features/tools/application/run-tool.utils';
import type { ToolDef } from '@/features/tools/application/tool.model';
import { useToolHost } from './tool-shell.context';
import { useToolActive } from './tool-tile';

/** One row of a flyout: the tool's icon, label and (for a tool with a key) the key. A tool that toggles says whether it is on; an action that has nothing to act on is dimmed. */
export function FlyoutRow({ tool, onDone }: { tool: ToolDef; onDone: () => void }) {
  const { shell } = useToolHost();
  const on = useToolActive(tool);
  const disabled = tool.useDisabled?.() ?? false;
  const toggles = !!tool.panel || !!tool.useActive;
  const Icon = tool.icon;
  return (
    <button
      type="button"
      className={`tr-row${on ? ' on' : ''}`}
      role={toggles ? 'menuitemcheckbox' : 'menuitem'}
      aria-checked={toggles ? on : undefined}
      disabled={disabled}
      title={tool.hint}
      data-tool={tool.id}
      onClick={() => {
        runTool(tool, shell, 'toggle');
        onDone();
      }}
    >
      <Icon size={20} aria-hidden />
      <span>{tool.label}</span>
      {tool.hotkey && <kbd className="tr-key">{tool.hotkey}</kbd>}
    </button>
  );
}

/** A row's neighbour in a menu: arrow keys, Home and End move focus and wrap nowhere. */
function moveFocus(menu: HTMLElement, key: string): boolean {
  const rows = [...menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
  if (rows.length === 0) return false;
  const at = rows.indexOf(document.activeElement as HTMLButtonElement);
  const to =
    key === 'Home'
      ? 0
      : key === 'End'
        ? rows.length - 1
        : key === 'ArrowDown'
          ? Math.min(rows.length - 1, at + 1)
          : key === 'ArrowUp'
            ? Math.max(0, at - 1)
            : -1;
  if (to < 0) return false;
  rows[to].focus();
  return true;
}

/**
 * The menu a group button or the Plan menu opens: a floating list beside the vertical rail or above the horizontal strip, inside the screen. Coordinates are measured in the
 * HUD's own space (the interface size zooms it), so it stays next to its button at any size. Esc and Left close it; the one Esc is used here, so the editor keeps its tool.
 */
export function RailFlyout({
  anchor,
  vertical,
  label,
  onClose,
  children,
}: {
  anchor: HTMLElement;
  vertical: boolean;
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.offsetParent;
    if (!el || !(host instanceof HTMLElement)) return;
    const hr = host.getBoundingClientRect();
    const k = hr.width / host.offsetWidth || 1; // the zoom of the HUD
    const r = anchor.getBoundingClientRect();
    const button = {
      left: (r.left - hr.left) / k,
      top: (r.top - hr.top) / k,
      right: (r.right - hr.left) / k,
      bottom: (r.bottom - hr.top) / k,
    };
    setAt(
      flyoutPosition(button, { w: el.offsetWidth, h: el.offsetHeight }, vertical, {
        w: host.offsetWidth,
        h: host.offsetHeight,
      }),
    );
  }, [anchor, vertical]);
  // after the position is applied: the menu is `visibility: hidden` until then, and a hidden element cannot take focus
  const placed = at !== null;
  useLayoutEffect(() => {
    if (!placed) return;
    (
      ref.current?.querySelector<HTMLElement>('.on:not(:disabled)') ??
      ref.current?.querySelector<HTMLElement>('button:not(:disabled)')
    )?.focus();
  }, [placed]);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' || (vertical && e.key === 'ArrowLeft')) {
      e.preventDefault();
      e.stopPropagation(); // the editor behind must not also end its tool
      onClose();
      anchor.focus();
    } else if (e.key === 'Tab') onClose();
    else if (moveFocus(e.currentTarget, e.key)) e.preventDefault();
  };
  return (
    <div
      ref={ref}
      className="tr-flyout hud brackets"
      role="menu"
      aria-label={label}
      style={{ left: at?.left ?? 0, top: at?.top ?? 0, visibility: at ? 'visible' : 'hidden' }}
      onKeyDown={onKey}
    >
      {children}
    </div>
  );
}
