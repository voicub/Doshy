'use client';
import { useEffect, type RefObject } from 'react';
import { FOCUSABLE, trapTarget } from '@/core/utils/focus-trap.utils';

/** Keeps Tab and Shift+Tab inside a modal dialog: past the last control focus goes to the first, and back. Pair it with `useRestoreFocus` to give focus back on close. */
export default function useFocusTrap(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const stops = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (n) => n.offsetParent !== null,
      );
      const to = trapTarget(
        stops.length,
        stops.indexOf(document.activeElement as HTMLElement),
        e.shiftKey,
      );
      if (to === null) return;
      e.preventDefault();
      stops[to]?.focus();
    };
    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  }, [root]);
}
