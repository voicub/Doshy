'use client';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { keepAlive } from '@/core/lib/frame-pacer.utils';
import { useExploded } from '@/core/lib/exploded.store';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { explodedLive } from '@/features/scene3d/domain/exploded.runtime';
import { stepToward } from '@/features/scene3d/domain/exploded.utils';

/**
 * Eases the exploded amount toward the slider, once per frame, and only while it is not there: a still scene (assembled or apart) costs nothing here. A change of mode folds the house
 * first (target 0), then lays it out in the new mode and unfolds it. Mount it BEFORE the levels so their frame callbacks read this frame's value. Reduced motion: jumps.
 */
export default function ExplodedDriver() {
  const reduced = useReducedMotion();
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const first = useExploded.getState();
    explodedLive.mode = first.mode;
    return useExploded.subscribe((s, prev) => {
      if (s.amount !== prev.amount || s.mode !== prev.mode || s.focus !== prev.focus) invalidate(); // a still scene waits for nobody: the picture has to be asked to move
    });
  }, [invalidate]);
  useFrame((_, dt) => {
    const s = useExploded.getState();
    const target = s.mode === explodedLive.mode ? s.amount : 0;
    const next = stepToward(explodedLive.k, target, dt, reduced);
    if (next === explodedLive.k) {
      if (s.mode !== explodedLive.mode) {
        explodedLive.mode = s.mode; // folded: from here the new mode unfolds
        keepAlive();
      }
      if (s.shown && next === 0 && s.amount === 0) s.setShown(false);
      return;
    }
    explodedLive.k = next;
    keepAlive();
    if (!s.shown && next > 0) s.setShown(true);
  });
  return null;
}
