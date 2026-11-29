'use client';
import { useMemo } from 'react';
import { areaPath, downsample, linePath, linearScale } from '@/features/mobile/domain/charts.utils';
import { useMotionLevel } from '@/features/mobile/presentation/motion.context';
import './mobile-charts.css';

const W = 100;
const H = 24;
const PAD = 2;
const POINTS = 48;

/** A tiny trend line that fills its width. Decorative (the value beside it carries the information); it draws in once when motion is on. */
export default function Sparkline({
  t,
  v,
  color = 'var(--mv-a, var(--accent))',
  fill = true,
  smooth = true,
  height = 24,
}: {
  t: readonly number[];
  v: readonly number[];
  color?: string;
  fill?: boolean;
  smooth?: boolean;
  height?: number;
}) {
  const level = useMotionLevel();
  const id = useMemo(() => Math.random().toString(36).slice(2, 8), []);
  const paths = useMemo(() => {
    const pts = downsample(t, v, POINTS);
    if (pts.length < 2) return null;
    const lo = Math.min(...pts.map((p) => p.y));
    const hi = Math.max(...pts.map((p) => p.y));
    const x = linearScale(pts[0].x, pts[pts.length - 1].x, 0, W);
    const y = linearScale(lo, hi, H - PAD, PAD);
    const scaled = pts.map((p) => ({ x: x(p.x), y: y(p.y) }));
    return { line: linePath(scaled, smooth), area: areaPath(scaled, H, { smooth }) };
  }, [t, v, smooth]);
  if (!paths)
    return (
      <svg
        className="mvs"
        style={{ '--mvs-h': `${height}px` } as React.CSSProperties}
        aria-hidden
      />
    );
  return (
    <svg
      className="mvs"
      style={{ '--mvs-h': `${height}px` } as React.CSSProperties}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      data-mlevel={level}
      aria-hidden
    >
      {fill && (
        <>
          <defs>
            <linearGradient id={`sp${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: color }} stopOpacity="0.32" />
              <stop offset="1" style={{ stopColor: color }} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path className="mvs-fill" d={paths.area} fill={`url(#sp${id})`} />
        </>
      )}
      <path className="mvs-line" d={paths.line} stroke={color} />
    </svg>
  );
}
