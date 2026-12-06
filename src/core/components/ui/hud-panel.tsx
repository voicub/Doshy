'use client';
import { XIcon } from '@phosphor-icons/react';
import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { isTypingTarget } from '@/core/utils/is-typing-target.utils';
import MonoLabel from './mono-label';
import { SheetGrab, useSheet, type SheetOptions } from './sheet';

/**
 * Primary panel: dark glass, hairline border, corner brackets, optional mono header with close. On compact screens the editing panels become sheets (Sheet.tsx, sheet.css).
 * A panel that can be closed is a (non-modal) dialog named by its title, so a screen reader is told it opened; one without a close button stays a plain complementary region.
 * Opened from a HUD control (a mode bar or rail button, a chip), it takes the focus and gives it back to that control when it closes; opened by a key, by a selection or from the
 * scene it leaves the focus where it is, and one that already put focus on a control of its own keeps it.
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
  const closable = !!onClose;
  const opener = useRef<HTMLElement | null>(null);
  // layout effects of the whole tree run before every passive one: read the opener before a child's effect moves focus inside
  useLayoutEffect(() => {
    const from = document.activeElement;
    opener.current =
      from instanceof HTMLElement && from.closest('.chrome') && !isTypingTarget(from) ? from : null;
  }, []);
  useEffect(() => {
    const el = ref.current;
    const from = opener.current;
    if (!closable || !el || !from) return undefined;
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    return () => {
      if (from.isConnected) from.focus({ preventScroll: true });
    };
  }, [ref, closable]);
  return (
    <aside
      ref={ref}
      className={`hud brackets ${className}`}
      role={onClose ? 'dialog' : undefined}
      aria-labelledby={titleId}
      tabIndex={closable ? -1 : undefined}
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
