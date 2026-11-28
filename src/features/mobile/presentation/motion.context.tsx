'use client';
import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  motionLevel,
  tweenAt,
  tweenMs,
  type MotionCeiling,
  type MotionLevel,
} from '@/features/mobile/domain/mobile-motion.utils';
import { useQuality } from '@/core/lib/quality.store';

/**
 * The shared motion system of mobile dashboards (docs/mobile.md, "Motion"). One number decides how much moves: the lowest of the dashboard's own ceiling
 * (`dashboard.motion`), the graphics tier (Eco and Light: nothing) and the system's reduced-motion setting. Cards read it with `useMotionLevel()`; CSS reads
 * it from the `data-mlevel` attribute that `CardFrame` and `Reveal` put on what they draw (mobileMotion.css). Only transform, opacity and SVG stroke offsets move.
 */

const CeilingContext = createContext<MotionCeiling>('full');

/** Gives every card below it the dashboard's motion ceiling. Without one a card assumes "full" (the tier and reduced motion still apply). */
export function MotionProvider({
  ceiling,
  children,
}: {
  ceiling: MotionCeiling;
  children: ReactNode;
}) {
  return createElement(CeilingContext, { value: ceiling }, children);
}

const QUERY = '(prefers-reduced-motion: reduce)';
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};
/** The system asked for less motion. Treated as "no" while rendering on the server. */
export const useReducedMotion = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );

/** How much may move for this dashboard on this device right now. `ceiling` overrides the provider's (the configurator's preview of a draft). */
export function useMotionLevel(ceiling?: MotionCeiling): MotionLevel {
  const fromProvider = useContext(CeilingContext);
  const tier = useQuality((s) => s.tier);
  const reduced = useReducedMotion();
  return motionLevel(ceiling ?? fromProvider, tier, reduced);
}

/** Runs a count-up from `from` to `to` on animation frames and returns how to stop it. Only the callback does work: no React state here. */
export function runTween(from: number, to: number, onFrame: (v: number) => void): () => void {
  const ms = tweenMs(from, to);
  const t0 = performance.now();
  let raf = 0;
  const step = (now: number) => {
    const elapsed = now - t0;
    onFrame(tweenAt(from, to, elapsed, ms));
    if (elapsed < ms) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

/**
 * A number that glides to its target (arc lengths, bar fills: anything drawn from a number). At level "off" it is the target itself. `intro` makes the first
 * value count up from zero instead of appearing. A new target during a glide continues from where the number is.
 */
export function useTween(target: number, intro = false): number {
  const level = useMotionLevel();
  const moves = level !== 'off' && Number.isFinite(target);
  const [shown, setShown] = useState(intro && moves ? 0 : target);
  const at = useRef(shown);
  useEffect(() => {
    if (!moves) {
      at.current = target;
      setShown(target);
      return;
    }
    return runTween(at.current, target, (v) => {
      at.current = v;
      setShown(v);
    });
  }, [target, moves]);
  return moves ? shown : target;
}
