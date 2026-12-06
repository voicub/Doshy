'use client';
import { useEffect, useRef } from 'react';
import { isTypingTarget } from '@/core/utils/is-typing-target.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { escapeAction, newestOpen, nextOrder, othersOf, type PanelKey } from './one-panel.utils';

/**
 * The dashboard's panel discipline, in one place: whatever opened last keeps its room (a compact screen fits one panel, a regular one has one per edge: the others
 * of its edge close), and Esc closes the one opened last (`escapeAction` decides, one listener for every panel). With no panel open Esc leaves the focused room.
 * A modal (palette, help, a dialog with `aria-modal`), cinema mode and a key a menu or field already used are left alone.
 */
export function usePanelStack(
  open: ReadonlySet<PanelKey>,
  closers: Record<PanelKey, () => void>,
  compact: boolean,
  modalOpen: boolean,
) {
  const prevOpen = useRef<ReadonlySet<PanelKey>>(new Set());
  const order = useRef<PanelKey[]>([]); // oldest first, newest last
  useEffect(() => {
    const keep = newestOpen(prevOpen.current, open);
    prevOpen.current = open;
    order.current = nextOrder(order.current, open);
    if (keep) for (const k of othersOf(open, keep, compact)) closers[k]();
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      const s = useStore.getState();
      const act = escapeAction({
        order: order.current,
        open,
        used: e.defaultPrevented,
        modal: modalOpen || document.querySelector('.scrim, [aria-modal="true"]') !== null,
        cinema: s.cinema,
        typing: isTypingTarget(e.target),
        roomFocused: s.view === 'live' && !!s.focusRoom,
      });
      if (act.do === 'none') return;
      e.preventDefault();
      if (act.do === 'room') s.setFocusRoom(null);
      else closers[act.panel]();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
}
