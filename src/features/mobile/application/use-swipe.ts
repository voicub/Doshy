'use client';
import { useEffect, useRef, type RefObject } from 'react';
import { lockAxis, swipeStep, type Axis } from '@/features/mobile/domain/mobile-layout.utils';

type Step = -1 | 1;
type Options = { enabled: boolean; canStep: (step: Step) => boolean; onStep: (step: Step) => void };

/** Things a finger drag belongs to: sliders, text, anything marked `data-noswipe` (charts that scrub) and anything that scrolls sideways (tables, tab chips). */
const OWN_DRAG = "[data-noswipe], input, select, textarea, [contenteditable], [role='slider']";
function ownsDrag(from: EventTarget | null, root: HTMLElement): boolean {
  for (let el = from instanceof Element ? from : null; el && el !== root; el = el.parentElement) {
    if (el.matches(OWN_DRAG)) return true;
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX))
      return true;
  }
  return false;
}

/**
 * Swipe sideways on `ref` to turn to the neighbour tab. Touch and pen only (a mouse drag selects text). The page follows the finger through one transform
 * written straight to the element (no React renders while dragging); at the first and last tab it follows a third as far, like a rubber band. A drag that
 * starts out vertical is the page scrolling and is never taken over (the element has `touch-action: pan-y`, so the browser keeps scrolling by itself).
 */
export function useSwipe(ref: RefObject<HTMLElement | null>, opts: Options): void {
  const latest = useRef(opts);
  useEffect(() => {
    latest.current = opts;
  });

  useEffect(() => {
    const el = ref.current;
    if (!el || !opts.enabled) return;
    let drag: { id: number; x: number; y: number; t: number; axis: Axis; dx: number } | null = null;
    let raf = 0;

    const paint = (dx: number) => {
      cancelAnimationFrame(raf);
      const step: Step = dx < 0 ? 1 : -1;
      raf = requestAnimationFrame(() => {
        el.style.transform = `translate3d(${latest.current.canStep(step) ? dx : dx / 3}px,0,0)`;
      });
    };
    const settle = (commit: boolean) => {
      cancelAnimationFrame(raf);
      delete el.dataset.drag;
      if (commit) {
        // the next tab slides in by itself: do not also slide this one back
        el.style.transition = 'none';
        requestAnimationFrame(() => {
          el.style.transition = '';
        });
      }
      el.style.transform = '';
    };

    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || !e.isPrimary || drag || ownsDrag(e.target, el)) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, axis: null, dx: 0 };
    };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      if (!drag.axis) {
        drag.axis = lockAxis(dx, e.clientY - drag.y);
        if (drag.axis === 'y') {
          drag = null;
          return;
        }
        if (!drag.axis) return;
        el.setPointerCapture(e.pointerId);
        el.dataset.drag = '1';
      }
      drag.dx = dx;
      paint(dx);
    };
    const end = (e: PointerEvent, cancelled: boolean) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { dx, t, axis } = drag;
      drag = null;
      if (axis !== 'x') return;
      const step = cancelled ? 0 : swipeStep(dx, e.timeStamp - t);
      const go = step !== 0 && latest.current.canStep(step);
      settle(go);
      if (go) latest.current.onStep(step);
    };
    const up = (e: PointerEvent) => end(e, false);
    const cancel = (e: PointerEvent) => end(e, true);

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      el.style.transform = '';
    };
  }, [ref, opts.enabled]);
}
