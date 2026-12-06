import './skeleton.css';

/**
 * A calm placeholder while something loads: `lines` bars of text, a `block` (card, rail cell) or a `circle`. One status region with a name, so a screen reader hears "Loading ..." once, not per bar.
 * The pulse is opacity only and stops on Eco and under reduced motion (skeleton.css).
 */
export default function Skeleton({
  label = 'Loading',
  shape = 'lines',
  lines = 3,
  width,
  height,
  className = '',
}: {
  label?: string;
  shape?: 'lines' | 'block' | 'circle';
  lines?: number;
  width?: number | string;
  height?: number | string;
  className?: string;
}) {
  return (
    <div
      className={`skeleton skeleton-${shape} ${className}`.trim()}
      role="status"
      aria-busy="true"
      aria-label={label}
      style={{ width, height }}
    >
      {shape === 'lines'
        ? Array.from({ length: Math.max(1, lines) }, (_, i) => (
            <i key={i} className="skeleton-bar" aria-hidden />
          ))
        : null}
    </div>
  );
}
