// Zoom and pan of the time axis: a range inside bounds, zoomed around a time, panned, picked by dragging, or fitted to a pinch. Pure: ranges are { from, to } in ms.

export type Range = { from: number; to: number };

/** The smallest span a zoom reaches: a hundredth of the whole window, at least a minute (or the whole window when that is smaller). */
export const minSpanOf = (bounds: Range): number =>
  Math.min(bounds.to - bounds.from, Math.max(60_000, (bounds.to - bounds.from) / 100));

/** A range moved and cut to fit the bounds, never narrower than `minSpan`; the span is kept when it only needs moving. */
export function clampRange(r: Range, bounds: Range, minSpan: number): Range {
  const full = bounds.to - bounds.from;
  const span = Math.min(full, Math.max(minSpan, r.to - r.from));
  const from = Math.min(
    bounds.to - span,
    Math.max(bounds.from, r.from + (r.to - r.from - span) / 2),
  );
  return { from, to: from + span };
}

/** Zoom by `factor` (below 1 in, above 1 out) keeping the time `anchor` where it is on screen. */
export function zoomAround(
  r: Range,
  bounds: Range,
  anchor: number,
  factor: number,
  minSpan: number,
): Range {
  const span = r.to - r.from;
  const frac = span > 0 ? (anchor - r.from) / span : 0.5;
  const next = Math.min(bounds.to - bounds.from, Math.max(minSpan, span * factor));
  return clampRange(
    { from: anchor - frac * next, to: anchor - frac * next + next },
    bounds,
    minSpan,
  );
}

/** The range shifted by `dt` ms, stopping at the bounds. */
export function panRange(r: Range, bounds: Range, dt: number): Range {
  const span = r.to - r.from;
  const from = Math.min(bounds.to - span, Math.max(bounds.from, r.from + dt));
  return { from, to: from + span };
}

/** The range a drag from time `a` to time `b` selects (either order); null when it is narrower than `minSpan` (a click, not a zoom). */
export function dragRange(a: number, b: number, bounds: Range, minSpan: number): Range | null {
  const from = Math.min(a, b);
  const to = Math.max(a, b);
  if (to - from < minSpan) return null;
  return clampRange({ from, to }, bounds, minSpan);
}

/** A pinch or two finger drag: the times `t1` and `t2` were under the fingers at x `x1` and `x2`; the range that keeps them there now, in a plot starting at `plotX`, `plotW` wide. */
export function pinchRange(
  t1: number,
  t2: number,
  x1: number,
  x2: number,
  plot: { x: number; w: number },
  bounds: Range,
  minSpan: number,
): Range | null {
  const dx = x2 - x1;
  if (Math.abs(dx) < 8 || t1 === t2) return null;
  const msPerPx = (t2 - t1) / dx;
  const from = t1 - (x1 - plot.x) * msPerPx;
  return clampRange({ from, to: from + plot.w * msPerPx }, bounds, minSpan);
}

/** True when the range is (about) the whole bounds, so "zoomed" can be turned off. */
export const isFull = (r: Range, bounds: Range): boolean =>
  r.from <= bounds.from + 1 && r.to >= bounds.to - 1;

/** A keyboard step: a fifth of the span. */
export const keyStep = (r: Range): number => (r.to - r.from) / 5;
