import { useCallback, useEffect, useMemo, useRef } from 'react';
import { moveCard } from '@/features/mobile/domain/mobile-dashboard.model';
import {
  autoScrollSpeed,
  dropIndex,
  flipDelta,
  type EditRect,
} from '@/features/mobile/domain/mobile-edit.utils';
import type { MotionLevel } from '@/features/mobile/domain/mobile-motion.utils';
import type { EditCard } from './use-edit-cards';
import { FLIP_MS, useFlip } from './use-flip';

const MOUSE_SLOP = 6;
const HOLD_MS = 350;
const HOLD_SLOP = 8;
const LIFT = 1.03;

type Drag = {
  card: EditCard;
  /** every card element of the grid in page order, and the visual order as indexes into it (slot -> element) */
  els: HTMLElement[];
  order: number[];
  slot: number;
  from: number;
  /** pointer offset inside the card at the start, and the pointer now */
  grab: { x: number; y: number };
  at: { x: number; y: number };
  scroller: HTMLElement | null;
  frame: number;
  stops: (() => void)[];
  /** the pointer is up: waiting for React to draw the new order before the temporary styles go */
  over: boolean;
};

type Pending = { card: EditCard; x: number; y: number; timer: number; immediate: boolean };

/** A card's place in the grid's own coordinates, from its layout (not from where a transform or an animation draws it). */
function slotRect(el: HTMLElement, grid: HTMLElement): EditRect {
  const rel = el.offsetParent === grid;
  return {
    left: el.offsetLeft - (rel ? 0 : grid.offsetLeft),
    top: el.offsetTop - (rel ? 0 : grid.offsetTop),
    width: el.offsetWidth,
    height: el.offsetHeight,
  };
}

const lift = (tx: number, ty: number) => `translate3d(${tx}px, ${ty}px, 0) scale(${LIFT})`;

/**
 * Drag to reorder on the live viewer. A mouse drags after 6 px; a finger or pen on the card drags after a 350 ms hold (a quicker move is the page scrolling), and the
 * grip drags at once. The dragged card follows the pointer with an imperative transform, the other cards re-order live with CSS `order` and FLIP, the page scrolls
 * near its edges, Escape cancels. On drop `onDrop(card, from, to)` commits through the store; `settle` (called after React drew the new order) clears the temporary
 * styles. Nothing here is React state: one animation frame at a time, only while the pointer or the scroll moves.
 */
export function useEditDrag(
  level: MotionLevel,
  onDrop: (card: EditCard, from: number, to: number) => void,
  onTap: (card: EditCard) => void,
) {
  const flip = useFlip(level);
  const drag = useRef<Drag | null>(null);
  const pending = useRef<Pending | null>(null);
  const cleanup = useRef<(() => void) | null>(null);

  const placeDragged = useCallback(
    (d: Drag) => {
      d.frame = 0;
      const { card, els, order, scroller } = d;
      let speed = 0;
      if (scroller) {
        const box = scroller.getBoundingClientRect();
        speed = autoScrollSpeed(d.at.y, box.top, box.bottom);
        scroller.scrollTop += speed;
      }
      const grid = card.grid;
      const inside = card.el.offsetParent === grid;
      const g = grid.getBoundingClientRect();
      const ox = g.left + (inside ? grid.clientLeft : 0);
      const oy = g.top + (inside ? grid.clientTop : 0);
      const to = dropIndex(
        order.map((i) => slotRect(els[i]!, grid)),
        d.at.x - ox,
        d.at.y - oy,
        d.slot,
      );
      if (to !== d.slot) {
        const next = moveCard(order, d.slot, to);
        const others = els.filter((el) => el !== card.el);
        flip(others, () =>
          next.forEach((elIndex, slot) => (els[elIndex]!.style.order = String(slot))),
        );
        d.order = next;
        d.slot = to;
      }
      const nat = slotRect(card.el, grid);
      card.el.style.transform = lift(
        d.at.x - d.grab.x - (ox + nat.left),
        d.at.y - d.grab.y - (oy + nat.top),
      );
      if (speed !== 0) d.frame = requestAnimationFrame(() => placeDragged(d));
    },
    [flip],
  );

  /** Back to the page's own layout: the temporary order and transform go, and the cards glide to where they now are. */
  const release = useCallback(() => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    d.stops.forEach((stop) => stop());
    cancelAnimationFrame(d.frame);
    const held = d.card.el.getBoundingClientRect();
    const others = d.els.filter((el) => el !== d.card.el);
    flip(others, () => {
      for (const el of d.els) {
        el.style.order = '';
        el.style.transform = '';
        el.removeAttribute('data-drag');
      }
    });
    document.querySelector('.mv-app')?.removeAttribute('data-dragging');
    if (level === 'off') return;
    const now = d.card.el.getBoundingClientRect();
    const delta = flipDelta(
      { left: held.left + held.width / 2, top: held.top + held.height / 2, width: 0, height: 0 },
      { left: now.left + now.width / 2, top: now.top + now.height / 2, width: 0, height: 0 },
    );
    if (delta)
      d.card.el.animate(
        [
          { transform: `translate3d(${delta.x}px, ${delta.y}px, 0) scale(${LIFT})` },
          { transform: 'none' },
        ],
        { duration: FLIP_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
      );
  }, [flip, level]);

  /** Called after React drew the new order: the lifted card lands. Does nothing while a drag is still going. */
  const settle = useCallback(() => {
    if (drag.current?.over) release();
  }, [release]);

  const finish = useCallback(
    (commit: boolean) => {
      const d = drag.current;
      if (!d || d.over) return;
      d.stops.forEach((stop) => stop());
      d.stops = [];
      cancelAnimationFrame(d.frame);
      if (commit && d.slot !== d.from) {
        d.over = true;
        onDrop(d.card, d.from, d.slot); // React draws the new order, then `settle` runs
        window.setTimeout(() => drag.current === d && release(), 400); // nothing changed after all (a refused edit): do not stay lifted
      } else release();
    },
    [onDrop, release],
  );

  const start = useCallback(
    (card: EditCard, x: number, y: number) => {
      const els = [...card.grid.children].filter(
        (c): c is HTMLElement => c instanceof HTMLElement && c.classList.contains('mv-card'),
      );
      const from = els.indexOf(card.el);
      if (from < 0) return;
      els.forEach((el, i) => (el.style.order = String(i)));
      const box = card.el.getBoundingClientRect();
      const d: Drag = {
        card,
        els,
        order: els.map((_, i) => i),
        slot: from,
        from,
        grab: { x: x - box.left, y: y - box.top },
        at: { x, y },
        scroller: card.el.closest<HTMLElement>('.mv-scroll'),
        frame: 0,
        stops: [],
        over: false,
      };
      drag.current = d;
      card.el.setAttribute('data-drag', '1');
      document.querySelector('.mv-app')?.setAttribute('data-dragging', '1');
      d.frame = requestAnimationFrame(() => placeDragged(d));
      const move = (e: PointerEvent) => {
        d.at = { x: e.clientX, y: e.clientY };
        d.frame ||= requestAnimationFrame(() => placeDragged(d));
      };
      const up = () => finish(true);
      const cancel = () => finish(false);
      const key = (e: KeyboardEvent) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        finish(false);
      };
      const block = (e: TouchEvent) => e.preventDefault(); // a finger that holds then moves must not scroll the page
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
      window.addEventListener('keydown', key, true);
      window.addEventListener('touchmove', block, { passive: false });
      d.stops.push(
        () => window.removeEventListener('pointermove', move),
        () => window.removeEventListener('pointerup', up),
        () => window.removeEventListener('pointercancel', cancel),
        () => window.removeEventListener('keydown', key, true),
        () => window.removeEventListener('touchmove', block),
      );
    },
    [finish, placeDragged],
  );

  /** A press on a card or its grip. `immediate` (mouse, grip) drags after a few pixels, else a hold starts the drag and a quick move leaves the page to scroll. */
  const arm = useCallback(
    (
      card: EditCard,
      e: { clientX: number; clientY: number; pointerType: string; button: number },
      grip: boolean,
    ) => {
      if (e.button > 0 || drag.current) return;
      cleanup.current?.();
      const immediate = grip || e.pointerType === 'mouse';
      const p: Pending = { card, x: e.clientX, y: e.clientY, timer: 0, immediate };
      pending.current = p;
      const end = () => {
        window.clearTimeout(p.timer);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', end);
        if (pending.current === p) pending.current = null;
        if (cleanup.current === end) cleanup.current = null;
      };
      const go = (x: number, y: number) => {
        end();
        start(card, x, y);
      };
      const move = (ev: PointerEvent) => {
        const far = Math.hypot(ev.clientX - p.x, ev.clientY - p.y);
        if (immediate && far > MOUSE_SLOP) go(ev.clientX, ev.clientY);
        else if (!immediate && far > HOLD_SLOP) end();
      };
      const up = () => {
        const tapped = pending.current === p;
        end();
        if (tapped && !grip) onTap(card);
      };
      cleanup.current = end;
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', end);
      if (!immediate) p.timer = window.setTimeout(() => go(p.x, p.y), HOLD_MS);
    },
    [onTap, start],
  );

  useEffect(
    () => () => {
      cleanup.current?.();
      release();
    },
    [release],
  );

  return useMemo(() => ({ arm, settle }), [arm, settle]);
}
