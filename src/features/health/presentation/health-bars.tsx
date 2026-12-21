'use client';
import type { DayBucket } from '@/features/health/domain/health-trend.utils';

const W = 7; // viewBox units per day
const H = 40;

const weekday = (ms: number): string =>
  new Date(ms).toLocaleDateString(undefined, { weekday: 'narrow' });

/**
 * One bar per day (the last `days` buckets) with a hairline at the goal. A day without data is a short tick, never a zero bar. Decorative beside the numbers next to it
 * (`label` is the sentence a screen reader gets); with `hidden` nothing is drawn.
 */
export default function HealthBars({
  buckets,
  days = 7,
  goal,
  label,
  hidden,
}: {
  buckets: readonly DayBucket[];
  days?: number;
  goal?: number;
  label: string;
  hidden: boolean;
}) {
  const shown = buckets.slice(-days);
  if (hidden || !shown.some((b) => b.value !== null)) return null;
  const top = Math.max(goal ?? 0, ...shown.map((b) => b.value ?? 0)) || 1;
  return (
    <figure className="hlt-bars" aria-label={label}>
      <svg viewBox={`0 0 ${W * shown.length} ${H}`} preserveAspectRatio="none" aria-hidden>
        {goal ? (
          <line
            className="hlt-bars-goal"
            x1={0}
            x2={W * shown.length}
            y1={H - (goal / top) * H}
            y2={H - (goal / top) * H}
          />
        ) : null}
        {shown.map((b, i) => {
          const h = b.value === null ? 1 : Math.max(1, (b.value / top) * H);
          return (
            <rect
              key={b.start}
              className="hlt-bar"
              data-empty={b.value === null ? 'true' : undefined}
              data-met={goal && b.value !== null && b.value >= goal ? 'true' : undefined}
              data-today={i === shown.length - 1 ? 'true' : undefined}
              x={i * W + 1.5}
              width={W - 3}
              y={H - h}
              height={h}
            />
          );
        })}
      </svg>
      <div className="hlt-bars-days" aria-hidden>
        {shown.map((b) => (
          <span key={b.start}>{weekday(b.start)}</span>
        ))}
      </div>
    </figure>
  );
}
