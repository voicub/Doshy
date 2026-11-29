'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { arcPath } from '@/features/mobile/domain/charts.utils';
import { useMotionLevel } from '@/features/mobile/presentation/motion.context';
import './mobile-charts.css';

/** The fraction a ring shows: it starts empty and glides to the value when motion is on, and is simply the value when it is off. */
export function useGrown(target: number): number {
  const level = useMotionLevel();
  const [shown, setShown] = useState(level === 'off' ? target : 0);
  useEffect(() => {
    if (level === 'off') return setShown(target);
    const raf = requestAnimationFrame(() => setShown(target));
    return () => cancelAnimationFrame(raf);
  }, [target, level]);
  return level === 'off' ? target : shown;
}

const SIZE = 100;
const R = 42;

/**
 * A progress ring: `frac` (0..1) of a full circle in `color`, with `children` in the middle. The arc is one path of length 1 drawn with a dash offset, so the
 * glide is a CSS transition of one property (no layout, no per-frame script).
 */
export default function Ring({
  frac,
  color,
  stroke = 9,
  size = 120,
  glow = false,
  children,
}: {
  frac: number;
  color: string;
  stroke?: number;
  size?: number;
  glow?: boolean;
  children?: ReactNode;
}) {
  const level = useMotionLevel();
  const f = useGrown(Math.min(1, Math.max(0, frac)));
  const d = arcPath(SIZE / 2, SIZE / 2, R, 0, 360);
  return (
    <div
      className="mvr"
      data-mlevel={level}
      style={{ '--mvr-size': `${size}px` } as React.CSSProperties}
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
        <path className="mvr-track" d={d} strokeWidth={stroke} />
        <path
          className={glow ? 'mvr-value mvr-glow' : 'mvr-value'}
          d={d}
          pathLength={1}
          strokeWidth={stroke}
          style={{ stroke: color, color, strokeDashoffset: 1 - f, opacity: f < 0.004 ? 0 : 1 }}
        />
      </svg>
      {children && <div className="mvr-centre">{children}</div>}
    </div>
  );
}
