'use client';
import { XIcon } from '@phosphor-icons/react';
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';

const FOCUSABLE =
  'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * A bottom sheet of the in-place edit mode (a full-screen page on a phone or a short window, see mobile-edit.css). A dialog: focus moves in, Tab stays inside,
 * a tap on the backdrop closes it and the page's Escape handling (MobileEditMode) closes it too; focus goes back to where it was.
 */
export default function MobileEditSheet({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.focus({ preventScroll: true });
    return () => before?.focus({ preventScroll: true });
  }, []);
  const trap = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || !panel.current) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items.at(-1);
    if (!first || !last) return;
    const at = document.activeElement;
    if (e.shiftKey && (at === first || at === panel.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && at === last) {
      e.preventDefault();
      first.focus();
    }
  };
  return (
    <div className="me-sheet-wrap">
      <div className="me-backdrop" onPointerDown={onClose} aria-hidden />
      <div
        ref={panel}
        className="me-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onKeyDown={trap}
      >
        <header className="me-sheet-h">
          <h2>{label}</h2>
          <button type="button" className="icon-btn me-tap" aria-label="Close" onClick={onClose}>
            <XIcon size={18} aria-hidden />
          </button>
        </header>
        <div className="me-sheet-b">{children}</div>
      </div>
    </div>
  );
}
