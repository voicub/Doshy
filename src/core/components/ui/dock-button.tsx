'use client';
import { useContext, type ReactNode } from 'react';
import { RowsCtx } from '@/core/components/ui/rows-ctx.utils';

/** A dock action: an icon button in the dock, a labelled row in the compact menu (RowsCtx). */
export function DockButton({
  label,
  text,
  shortcut,
  active,
  disabled,
  stay,
  dev,
  onClick,
  children,
}: {
  label: string;
  /** row label in the compact menu (default: label) */ text?: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  /** compact menu: keep the menu open after the tap */ stay?: boolean;
  /** developer-ish: hidden in kiosk mode */ dev?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const rows = useContext(RowsCtx);
  if (rows) {
    return (
      <button
        type="button"
        className={`more-row ${active ? 'active' : ''}`}
        data-dev={dev ? '' : undefined}
        aria-pressed={active}
        aria-label={label}
        disabled={disabled}
        onClick={() => {
          onClick();
          if (!stay) rows.done();
        }}
      >
        {children}
        <span className="more-text">{text ?? label}</span>
      </button>
    );
  }
  return (
    <button
      className={`dock-btn tip ${active ? 'active' : ''}`}
      data-tip={shortcut ? `${label}  ${shortcut}` : label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
