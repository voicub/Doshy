'use client';
import { useEffect, type RefObject } from 'react';
import { rovingTarget } from '@/core/utils/roving.utils';

const POPUP = '.t-menu, [role="menu"], [role="dialog"]'; // the buttons inside a drop-down are not toolbar items

/** The enabled, visible buttons of the toolbar, left to right (a button inside one of its pop-ups is not one). */
const itemsOf = (root: HTMLElement): HTMLButtonElement[] =>
  [...root.querySelectorAll<HTMLButtonElement>('button')].filter(
    (b) => !b.disabled && !b.closest(POPUP) && b.getClientRects().length > 0,
  );

/**
 * The WAI-ARIA toolbar pattern for a row of buttons: the row is ONE tab stop (the button used last, the first at the start), Left and Right (Up and Down too) move between
 * the buttons, Home and End jump. A strip of eight buttons would otherwise cost a keyboard user eight Tab presses before the mode bar. Attach the ref to the element that
 * holds the buttons (give it `role="toolbar"` and a label); buttons that appear or go later (an open window chip) are picked up.
 */
export default function useRovingToolbar(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let current: HTMLElement | null = null;
    const sync = () => {
      const list = itemsOf(root);
      if (!current || !list.includes(current as HTMLButtonElement)) current = list[0] ?? null;
      for (const b of list) b.tabIndex = b === current ? 0 : -1;
    };
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target instanceof HTMLElement ? e.target : null;
      if (!t || t.closest(POPUP) || !itemsOf(root).includes(t as HTMLButtonElement)) return;
      current = t;
      sync();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest(POPUP)) return;
      const list = itemsOf(root);
      const at = list.indexOf(e.target as HTMLButtonElement);
      if (at < 0) return;
      const to = rovingTarget(e.key, at, list.length);
      if (to < 0) return;
      e.preventDefault();
      list[to].focus();
    };
    sync();
    const mo = new MutationObserver(sync); // children only: setting tabIndex is an attribute change and must not loop
    mo.observe(root, { childList: true, subtree: true });
    addEventListener('resize', sync); // a media query may hide a button
    root.addEventListener('focusin', onFocusIn);
    root.addEventListener('keydown', onKey);
    return () => {
      mo.disconnect();
      removeEventListener('resize', sync);
      root.removeEventListener('focusin', onFocusIn);
      root.removeEventListener('keydown', onKey);
    };
  }, [ref]);
}
