'use client';
import { useEffect, type RefObject } from 'react';

/**
 * The look's "cursor light": a soft glow that follows the pointer (or a finger) over a card. One listener on the dashboard root; the card under the pointer gets its
 * `--mx` / `--my` (px inside the card) at most once per frame, which its stylesheet turns into a gradient (mobile-skin-cards.css). Off when `enabled` is false.
 */
export function useCardLight(root: RefObject<HTMLElement | null>, enabled: boolean): void {
  useEffect(() => {
    const el = root.current;
    if (!el || !enabled) return;
    let frame = 0;
    let lit: HTMLElement | null = null;
    let at: PointerEvent | null = null;
    const draw = () => {
      frame = 0;
      const e = at;
      const card =
        e && e.target instanceof Element ? e.target.closest<HTMLElement>('.mv-card') : null;
      if (lit && lit !== card) lit.style.removeProperty('--mx');
      lit = card;
      if (!e || !card) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${Math.round(e.clientX - box.left)}px`);
      card.style.setProperty('--my', `${Math.round(e.clientY - box.top)}px`);
    };
    const move = (e: PointerEvent) => {
      at = e;
      frame ||= requestAnimationFrame(draw);
    };
    const leave = () => {
      at = null;
      frame ||= requestAnimationFrame(draw);
    };
    el.addEventListener('pointermove', move, { passive: true });
    el.addEventListener('pointerdown', move, { passive: true });
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointerup', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerdown', move);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('pointerup', leave);
      cancelAnimationFrame(frame);
      lit?.style.removeProperty('--mx');
    };
  }, [root, enabled]);
}
