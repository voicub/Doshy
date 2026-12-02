// The exact-line half of trace-edges.utils: from the edge points a vote found, the line they lie on and the stretches of it that are really drawn.
export const RAD = Math.PI / 180;
export const TURN = 360;
export const SPREAD = 8; // degrees: a point votes only for lines whose normal is this near its own gradient direction
export const NEAR = 1.5; // pixels: an edge point this close to a line is on it
export const WIDE = 3; // the first fit is looser, because a 1 degree vote bin is a few pixels off at the far end of a long wall
const GAP = 6; // a gap along a line longer than this (pixels) ends the run

/** Thinned edge points: position, gradient direction (degrees, 0..360) and how many real points each stands for (more than 1 once sampled down). */
export type Points = { xs: Int16Array; ys: Int16Array; th: Int16Array; n: number; weight: number };
/** A line as its unit normal (c, s), its distance `rho` from the origin along it, and the normal's angle `deg` in 0..360 (the side the edge faces). */
export type Fit = { c: number; s: number; rho: number; deg: number };
export type Run = { a: number; b: number; count: number };

const angDiff = (a: number, b: number) => {
  const d = Math.abs(a - b) % TURN;
  return d > TURN / 2 ? TURN - d : d;
};

/** The line through the edge points within `tol` of `l` that face the same way, by total least squares; null when too few are there. */
export function refit(p: Points, l: Fit, tol: number): Fit | null {
  let [n, sx, sy, sxx, syy, sxy] = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < p.n; i++) {
    const [x, y] = [p.xs[i], p.ys[i]];
    if (Math.abs(x * l.c + y * l.s - l.rho) > tol || angDiff(p.th[i], l.deg) > SPREAD + 2) continue;
    n++;
    sx += x;
    sy += y;
    sxx += x * x;
    syy += y * y;
    sxy += x * y;
  }
  if (n < 5) return null;
  const [mx, my] = [sx / n, sy / n];
  const along = 0.5 * Math.atan2(2 * (sxy / n - mx * my), sxx / n - mx * mx - (syy / n - my * my));
  let [c, s] = [-Math.sin(along), Math.cos(along)];
  if (c * l.c + s * l.s < 0) [c, s] = [-c, -s]; // the line keeps the side its edges face: the two edges of a stroke are two lines
  return { c, s, rho: mx * c + my * s, deg: (Math.round(Math.atan2(s, c) / RAD) + TURN) % TURN };
}

/** The stretches of `l` (positions along it) where edge points sit without a gap longer than GAP. `scratch` holds the positions. */
export function runsOf(p: Points, l: Fit, scratch: Float64Array): Run[] {
  let m = 0;
  for (let i = 0; i < p.n; i++) {
    const [x, y] = [p.xs[i], p.ys[i]];
    if (Math.abs(x * l.c + y * l.s - l.rho) <= NEAR && angDiff(p.th[i], l.deg) <= SPREAD + 2)
      scratch[m++] = y * l.c - x * l.s;
  }
  const ts = scratch.subarray(0, m).sort();
  const runs: Run[] = [];
  for (let i = 0; i < m; i++) {
    const last = runs[runs.length - 1];
    if (last && ts[i] - last.b <= GAP) [last.b, last.count] = [ts[i], last.count + 1];
    else runs.push({ a: ts[i], b: ts[i], count: 1 });
  }
  return runs;
}
