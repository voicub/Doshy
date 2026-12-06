'use client';
import { XIcon } from '@phosphor-icons/react';
import { useId, type ReactNode } from 'react';
import MonoLabel from './mono-label';
import { SheetGrab, useSheet, type SheetOptions } from './sheet';

/**
 * Primary panel: dark glass, hairline border, corner brackets, optional mono header with close. On compact screens the editing panels become sheets (Sheet.tsx, sheet.css).
 * A panel that can be closed is a (non-modal) dialog named by its title, so a screen reader is told it opened; one without a close button stays a plain complementary region.
 */
export default function HudPanel({
  title,
  meta,
  onClose,
  className = '',
  detents,
  initial,
  children,
}: SheetOptions & {
  title: string;
  meta?: ReactNode;
  onClose?: () => void;
  className?: string;
  children: ReactNode;
}) {
  const { ref, state, grab } = useSheet(onClose, { detents, initial });
  const titleId = useId();
  return (
    <aside
      ref={ref}
      className={`hud brackets ${className}`}
      role={onClose ? 'dialog' : undefined}
      aria-labelledby={titleId}
      data-sheet={state}
    >
      <SheetGrab grab={grab} />
      <header className="hud-head">
        <MonoLabel id={titleId}>{title}</MonoLabel>
        {meta && <span className="hud-meta">{meta}</span>}
        {onClose && (
          <button
            className="icon-btn"
            onClick={onClose}
            aria-label={`Close ${title.toLowerCase()}`}
          >
            <XIcon size={14} />
          </button>
        )}
      </header>
      {children}
    </aside>
  );
}
