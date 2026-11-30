// Hover and touch on the chart: which time the pointer is nearest to across all series, and each series' value there. Works on the drawn points (time, value, pixel y). Pure.

export type HitPoint = {
  t: number;
  v: number;
  /** pixel y of the point as drawn (the top of a stacked layer) */ y: number;
};
export type HitSeries = {
  key: string;
  pts: readonly HitPoint[];
  /** a point further away than this (ms) is not "at" a time */ tol: number;
};
export type HitRow = { key: string; t: number; v: number; y: number };

/** Index of the point nearest in time to `t` in time ordered points (-1 for none). */
export function nearestPoint(pts: readonly HitPoint[], t: number): number {
  if (!pts.length) return -1;
  let lo = 0;
  let hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].t <= t) lo = mid;
    else hi = mid;
  }
  return Math.abs(pts[lo].t - t) <= Math.abs(pts[hi].t - t) ? lo : hi;
}

/** The time of the point nearest to `t` among all series (the crosshair snaps to it), or null when no series has a point. */
export function snapTime(series: readonly HitSeries[], t: number): number | null {
  let best: number | null = null;
  let dist = Infinity;
  for (const s of series) {
    const i = nearestPoint(s.pts, t);
    if (i < 0) continue;
    const d = Math.abs(s.pts[i].t - t);
    if (d < dist) {
      dist = d;
      best = s.pts[i].t;
    }
  }
  return best;
}

/** Each series' point at the snapped time: its nearest point when it lies within the series' tolerance, else nothing for that series. */
export function rowsAt(series: readonly HitSeries[], t: number): HitRow[] {
  const out: HitRow[] = [];
  for (const s of series) {
    const i = nearestPoint(s.pts, t);
    if (i < 0 || Math.abs(s.pts[i].t - t) > s.tol) continue;
    out.push({ key: s.key, t: s.pts[i].t, v: s.pts[i].v, y: s.pts[i].y });
  }
  return out;
}

/** Where a tooltip `w` wide goes beside a pointer at `x` inside a plot `plotW` wide: right of the pointer, or left when it would not fit. */
export function tipLeft(x: number, w: number, plotW: number, gap = 14): number {
  const right = x + gap;
  return right + w <= plotW ? right : Math.max(0, x - gap - w);
}
