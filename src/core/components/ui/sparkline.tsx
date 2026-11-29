'use client';

import type { Line } from '@/core/utils/trend-line.model';

/** Tiny inline trend line. Decorative: the value next to it carries the information. */
export default function Sparkline({
  line,
  width = 96,
  height = 22,
  className = '',
}: {
  line?: Line;
  width?: number;
  height?: number;
  className?: string;
}) {
  if (!line || line.v.length < 2)
    return <svg className={`spark ${className}`} width={width} height={height} aria-hidden />;
  const lo = Math.min(...line.v);
  const hi = Math.max(...line.v);
  const t0 = line.t[0];
  const span = line.t[line.t.length - 1] - t0 || 1;
  const pts = line.v.map(
    (v, i) =>
      `${(((line.t[i] - t0) / span) * (width - 2) + 1).toFixed(1)},${(height - 2 - ((v - lo) / (hi - lo || 1)) * (height - 4)).toFixed(1)}`,
  );
  return (
    <svg
      className={`spark ${className}`}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
    >
      <polyline points={pts.join(' ')} />
    </svg>
  );
}
