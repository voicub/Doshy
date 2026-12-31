'use client';
import { useEffect } from 'react';
import { PACE } from '@/core/lib/frame-pacer.utils';
import { isLite, useQuality } from '@/core/lib/quality.store';
import { createIdle } from '@/core/utils/idle.utils';
import './lite.css';

/** Anything a person does at the page: the endless decorative pulses (lite.css) come back at once. */
const ACTIVITY = ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart'] as const;

/** `data-unattended="1"` on <html> once nobody has touched the page for PACE.unattendedAfterMs (a wall display, a card, a window left open); any input removes it. */
function useStillAttribute() {
  useEffect(() => {
    const root = document.documentElement;
    const idle = createIdle(
      {
        now: Date.now,
        setTimer: (fn, ms) => window.setTimeout(fn, ms),
        clearTimer: (handle) => window.clearTimeout(handle as number),
      },
      (still) =>
        still ? root.setAttribute('data-unattended', '1') : root.removeAttribute('data-unattended'),
    );
    idle.setTimeout(PACE.unattendedAfterMs);
    const onActivity = () => (idle.isIdle() ? idle.wake() : idle.poke());
    for (const type of ACTIVITY)
      window.addEventListener(type, onActivity, { capture: true, passive: true });
    return () => {
      for (const type of ACTIVITY) window.removeEventListener(type, onActivity, { capture: true });
      idle.stop();
      root.removeAttribute('data-unattended');
    };
  }, []);
}

/** Writes `data-lite="1"` on <html> while the graphics tier is Eco, so src/core/components/ui/lite.css can drop the HUD's blur, glows and endless pulses; and `data-unattended` while nobody is there (the pulses only). Renders nothing. */
export default function LiteClass() {
  const lite = useQuality((s) => isLite(s.tier));
  useStillAttribute();
  useEffect(() => {
    const root = document.documentElement;
    if (lite) root.setAttribute('data-lite', '1');
    else root.removeAttribute('data-lite');
  }, [lite]);
  return null;
}
