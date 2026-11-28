'use client';
import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { decimalsOf, tweenText } from '@/features/mobile/domain/mobile-motion.utils';
import { runTween, useMotionLevel } from './motion.context';

/** Brings what is inside in with the card entrance (rise and fade, `index` places it in the stagger). At level "off" it is a plain div. mobileMotion.css draws it. */
export function Reveal({
  index = 0,
  className,
  children,
}: {
  index?: number;
  className?: string;
  children: ReactNode;
}) {
  const level = useMotionLevel();
  return (
    <div
      className={className ? `mv-reveal ${className}` : 'mv-reveal'}
      data-mlevel={level}
      style={{ '--mv-i': index } as CSSProperties}
    >
      {children}
    </div>
  );
}

// useLayoutEffect warns on the server; the viewer is client-rendered, but the preview and tests may not be
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * A number that counts to its value (`intro` counts up from zero the first time). The text is written straight into the element on animation frames, so the
 * glide costs no React renders. `format` turns the number into its words ("1.25 kW"); the default keeps the decimals of the target.
 */
export function Tween({
  value,
  format,
  intro = false,
  className,
}: {
  value: number;
  format?: (n: number) => string;
  intro?: boolean;
  className?: string;
}) {
  const level = useMotionLevel();
  const node = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null);
  const text = (n: number) => (format ? format(n) : tweenText(n, decimalsOf(value)));
  useBeforePaint(() => {
    const el = node.current;
    if (!el) return;
    const from = shown.current ?? (intro && level !== 'off' ? 0 : value);
    const write = (n: number) => {
      shown.current = n;
      el.textContent = text(n);
    };
    if (level === 'off' || !Number.isFinite(value) || from === value) return void write(value);
    return runTween(from, value, write);
    // `text` only closes over value and format; a new format function every render must not restart the glide
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, level, intro]);
  return <span ref={node} className={className} />;
}
