import { fmtAxisTime } from '@/features/live/domain/stats.utils';
import { tickLabel, type Scale } from '@/features/mobile/domain/charts.utils';

/** Horizontal guide lines with their values, left (`side` 0) or right (`side` 1) of the plot. `labels` off draws only the lines. */
export function YAxis({
  ticks,
  y,
  left,
  right,
  side,
  labels = true,
  grid = true,
}: {
  ticks: number[];
  y: Scale;
  left: number;
  right: number;
  side: 0 | 1;
  labels?: boolean;
  grid?: boolean;
}) {
  const step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : Infinity;
  return (
    <g className="mvc-axis" aria-hidden>
      {ticks.map((t) => (
        <g key={t}>
          {grid && <line className="mvc-grid" x1={left} x2={right} y1={y(t)} y2={y(t)} />}
          {labels && (
            <text
              className="mvc-tick"
              x={side === 0 ? left - 6 : right + 6}
              y={y(t)}
              textAnchor={side === 0 ? 'end' : 'start'}
              dominantBaseline="central"
            >
              {tickLabel(t, step)}
            </text>
          )}
        </g>
      ))}
    </g>
  );
}

/** Time labels under the plot: clock times for a day or less, weekday and date for longer. The end labels hug the plot edges so they are not cut off. */
export function XAxis({
  ticks,
  x,
  y,
  from,
  to,
  left,
  right,
}: {
  ticks: number[];
  x: Scale;
  y: number;
  from: number;
  to: number;
  left: number;
  right: number;
}) {
  return (
    <g className="mvc-axis" aria-hidden>
      {ticks.map((t) => {
        const px = x(t);
        return (
          <text
            key={t}
            className="mvc-tick"
            x={px}
            y={y}
            textAnchor={px - left < 16 ? 'start' : right - px < 16 ? 'end' : 'middle'}
          >
            {fmtAxisTime(t, to - from)}
          </text>
        );
      })}
    </g>
  );
}
