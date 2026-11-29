import { useCallback } from 'react';
import { flipDelta } from '@/features/mobile/domain/mobile-edit.utils';
import type { MotionLevel } from '@/features/mobile/domain/mobile-motion.utils';

export const FLIP_MS = 180;

/**
 * FLIP for the edit mode: `flip(els, change)` records where each element is, runs `change` (which moves them, e.g. by setting CSS `order`), measures again and
 * glides every element that moved from its old place to the new one with a transform animation. At motion level "off" the elements just jump.
 */
export function useFlip(level: MotionLevel) {
  return useCallback(
    (els: readonly HTMLElement[], change: () => void) => {
      const before = els.map((el) => el.getBoundingClientRect());
      change();
      if (level === 'off') return;
      els.forEach((el, i) => {
        const delta = flipDelta(before[i]!, el.getBoundingClientRect());
        if (!delta) return;
        el.animate(
          [{ transform: `translate3d(${delta.x}px, ${delta.y}px, 0)` }, { transform: 'none' }],
          { duration: FLIP_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
        );
      });
    },
    [level],
  );
}
