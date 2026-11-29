'use client';
import { useEffect, type RefObject } from 'react';

/** What a press lights up: a tile or a tab button. */
const TARGET = '.mv-tile, .mv-tablist [role="tab"]';

/**
 * The halo of a press: a soft ring that spreads from the point a finger touched (mobile-press.css). One listener on the dashboard root; the pressed tile gets `--hx` / `--hy`
 * (px inside it) and a `data-halo` that alternates between two values so the CSS animation restarts on every press. Nothing is added to the DOM and nothing runs afterwards.
 * Off when `enabled` is false (Eco, reduced motion, a dashboard whose motion is off).
 */
export function usePressHalo(root: RefObject<HTMLElement | null>, enabled: boolean): void {
  useEffect(() => {
    const el = root.current;
    if (!el || !enabled) return;
    const press = (e: PointerEvent) => {
      const hit = e.target instanceof Element ? e.target.closest<HTMLElement>(TARGET) : null;
      if (!hit || hit.hasAttribute('disabled') || hit.getAttribute('aria-disabled') === 'true')
        return;
      const box = hit.getBoundingClientRect();
      hit.style.setProperty('--hx', `${Math.round(e.clientX - box.left)}px`);
      hit.style.setProperty('--hy', `${Math.round(e.clientY - box.top)}px`);
      hit.dataset.halo = hit.dataset.halo === 'a' ? 'b' : 'a';
    };
    el.addEventListener('pointerdown', press, { passive: true });
    return () => el.removeEventListener('pointerdown', press);
  }, [root, enabled]);
}
