'use client';
import { useEffect, useRef } from 'react';
import { registerEscapeClaim } from '@/core/utils/escape-claim.utils';
import { isTypingTarget } from '@/core/utils/is-typing-target.utils';
import { useStore } from '@/features/plans/application/plans.store';
import {
  escapeAction,
  escapeTarget,
  newestOpen,
  nextOrder,
  othersOf,
  type PanelKey,
} from './one-panel.utils';

/** A dialog, the palette or a scrim is on screen. */
const domModalOpen = () => document.querySelector('.scrim, [aria-modal="true"]') !== null;

/**
 * The dashboard's panel discipline, in one place: whatever opened last keeps its room (a compact screen fits one panel, a regular one has one per edge: the others
 * of its edge close), and Esc closes the one opened last (`escapeAction` decides, one listener for every panel). With no panel open Esc leaves the focused room.
 * A modal (palette, help, a dialog with `aria-modal`), cinema mode and a key a menu or field already used are left alone.
 * The editors' own Esc handlers (end the tool, drop the selection) ask `escapeTaken` first, so one Esc never closes a panel and ends the tool.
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
  useEffect(() =>
    registerEscapeClaim(
      () => modalOpen || escapeTarget(order.current, open) !== null || domModalOpen(),
    ),
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      const s = useStore.getState();
      const act = escapeAction({
        order: order.current,
        open,
        used: e.defaultPrevented,
        modal: modalOpen || domModalOpen(),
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
