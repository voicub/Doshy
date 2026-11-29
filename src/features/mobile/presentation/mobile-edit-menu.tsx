'use client';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CopyIcon,
  GearSixIcon,
  MinusIcon,
  PaletteIcon,
  PlusIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

export type MenuAction =
  'settings' | 'look' | 'duplicate' | 'remove' | 'earlier' | 'later' | 'wider' | 'narrower' | 'add';

type Item = { do: MenuAction; label: string; icon: ReactNode; off?: boolean; danger?: boolean };

/**
 * The quick menu of one card, a popover under its "..." button. It is drawn by the edit mode, not inside the card, so the card's rounded clip can not cut it.
 * Arrow keys move through it, Escape (handled by the page) and a tap outside close it.
 */
export default function MobileEditMenu({
  title,
  anchor,
  first,
  last,
  canWiden,
  canNarrow,
  canLook,
  canAdd,
  onPick,
  onClose,
}: {
  title: string;
  anchor: DOMRect;
  first: boolean;
  last: boolean;
  canWiden: boolean;
  canNarrow: boolean;
  canLook: boolean;
  canAdd: boolean;
  onPick: (action: MenuAction) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.querySelector<HTMLElement>('button:not([disabled])')?.focus(), []);
  const items: Item[] = [
    { do: 'settings', label: 'Settings', icon: <GearSixIcon size={16} aria-hidden /> },
    ...(canLook
      ? [{ do: 'look', label: 'Look', icon: <PaletteIcon size={16} aria-hidden /> } as const]
      : []),
    { do: 'duplicate', label: 'Duplicate', icon: <CopyIcon size={16} aria-hidden /> },
    {
      do: 'earlier',
      label: 'Move earlier',
      icon: <ArrowLeftIcon size={16} aria-hidden />,
      off: first,
    },
    { do: 'later', label: 'Move later', icon: <ArrowRightIcon size={16} aria-hidden />, off: last },
    { do: 'wider', label: 'Wider', icon: <PlusIcon size={16} aria-hidden />, off: !canWiden },
    {
      do: 'narrower',
      label: 'Narrower',
      icon: <MinusIcon size={16} aria-hidden />,
      off: !canNarrow,
    },
    {
      do: 'add',
      label: 'Add a card after this one',
      icon: <PlusIcon size={16} aria-hidden />,
      off: !canAdd,
    },
    { do: 'remove', label: 'Delete', icon: <TrashIcon size={16} aria-hidden />, danger: true },
  ];
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = [...(box.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
  };
  const vw = window.innerWidth;
  return (
    <div className="me-menu-wrap">
      <div className="me-backdrop me-clear" onPointerDown={onClose} aria-hidden />
      <div
        ref={box}
        className="me-menu"
        role="menu"
        aria-label={`${title}: options`}
        style={{ top: anchor.bottom + 6, right: Math.max(8, vw - anchor.right) }}
        onKeyDown={key}
      >
        {items.map((it) => (
          <button
            key={it.do}
            type="button"
            role="menuitem"
            className="me-item"
            data-danger={it.danger ? '1' : undefined}
            disabled={it.off}
            onClick={() => onPick(it.do)}
          >
            {it.icon}
            {it.label}
          </button>
        ))}
      </div>
    </div>
  );
}
