// Grid A* (string-pulled) and routes: the hops between rooms and the way home of the robot vacuum.
import type { Pt } from '@/features/plans/domain/plan.model';
import {
  CELL,
  cellOf,
  cellPt,
  nearestFree,
  type Grid,
} from '@/features/ambient/domain/vacuum-grid.utils';

const N8: [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/** Straight segment lies in free cells (sampled every quarter cell, so it cannot clip a blocked cell's corner by more than ~1 cm). */
function los(g: Grid, a: Pt, b: Pt): boolean {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (CELL / 4));
  for (let k = 1; k < steps; k++) {
    const c = cellOf(g, { x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps });
    if (c < 0 || !g.free[c]) return false;
  }
  return true;
}

/** String pulling: drop every waypoint the robot can skip without leaving free space. */
export function smooth(g: Grid, pts: Pt[]): Pt[] {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  let a = 0;
  while (a < pts.length - 1) {
    let b = a + 1;
    while (b + 1 < pts.length && los(g, pts[a], pts[b + 1])) b++;
    out.push(pts[b]);
    a = b;
  }
  return out;
}

/** Binary min-heap of [priority, cell]. */
class Heap {
  private k: number[] = [];
  private v: number[] = [];
  get size() {
    return this.k.length;
  }
  push(key: number, val: number) {
    let i = this.k.push(key) - 1;
    this.v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.k[p] <= this.k[i]) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop(): number {
    const top = this.v[0];
    const lk = this.k.pop();
    const lv = this.v.pop();
    if (lk !== undefined && lv !== undefined && this.k.length) {
      this.k[0] = lk;
      this.v[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.k.length && this.k[l] < this.k[m]) m = l;
        if (r < this.k.length && this.k[r] < this.k[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
  private swap(a: number, b: number) {
    [this.k[a], this.k[b]] = [this.k[b], this.k[a]];
    [this.v[a], this.v[b]] = [this.v[b], this.v[a]];
  }
}

/** Shortest path between two points through free floor (8-connected grid A*, then string-pulled). Starts at `a`, ends at `b`; null when either is walled off. */
export function findPath(g: Grid, a: Pt, b: Pt): Pt[] | null {
  const s = nearestFree(g, a);
  const t = nearestFree(g, b);
  if (s < 0 || t < 0) return null;
  const n = g.nx * g.ny;
  const cost = new Float32Array(n).fill(Infinity);
  const from = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const ti = t % g.nx;
  const tj = Math.floor(t / g.nx);
  const h = (c: number) => {
    const dx = Math.abs((c % g.nx) - ti);
    const dy = Math.abs(Math.floor(c / g.nx) - tj);
    return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
  };
  const open = new Heap();
  cost[s] = 0;
  open.push(h(s), s);
  while (open.size) {
    const c = open.pop();
    if (done[c]) continue;
    done[c] = 1;
    if (c === t) break;
    const i = c % g.nx;
    const j = (c - i) / g.nx;
    for (const [di, dj, w] of N8) {
      const x = i + di;
      const y = j + dj;
      if (x < 0 || y < 0 || x >= g.nx || y >= g.ny) continue;
      const k = y * g.nx + x;
      if (!g.free[k] || done[k]) continue;
      if (di && dj && (!g.free[j * g.nx + x] || !g.free[y * g.nx + i])) continue; // no cutting a corner
      const nc = cost[c] + w;
      if (nc < cost[k]) ((cost[k] = nc), (from[k] = c), open.push(nc + h(k), k));
    }
  }
  if (!done[t]) return null;
  const cells: number[] = [];
  for (let c = t; c >= 0; c = from[c]) cells.push(c);
  return [
    a,
    ...smooth(
      g,
      cells.reverse().map((c) => cellPt(g, c)),
    ),
    b,
  ];
}

// ---------- routes ----------

export type Route = { pts: Pt[]; cum: number[]; len: number };

export function makeRoute(pts: Pt[]): Route {
  const clean = pts.filter(
    (p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 1e-6,
  );
  const cum = [0];
  for (let i = 1; i < clean.length; i++)
    cum.push(cum[i - 1] + Math.hypot(clean[i].x - clean[i - 1].x, clean[i].y - clean[i - 1].y));
  return { pts: clean, cum, len: cum[cum.length - 1] ?? 0 };
}

/** Index of the segment containing distance `s` along the route. */
export function segmentAt(r: Route, s: number): number {
  let lo = 0;
  let hi = Math.max(0, r.pts.length - 2);
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (r.cum[mid] <= s) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Position and unit direction at distance `s` along the route (clamped to its ends). */
export function pointAt(r: Route, s: number): { x: number; y: number; hx: number; hy: number } {
  if (r.pts.length < 2) return { x: r.pts[0]?.x ?? 0, y: r.pts[0]?.y ?? 0, hx: 1, hy: 0 };
  const k = segmentAt(r, Math.min(Math.max(s, 0), r.len));
  const a = r.pts[k];
  const b = r.pts[k + 1];
  const seg = r.cum[k + 1] - r.cum[k] || 1;
  const f = Math.min(Math.max((s - r.cum[k]) / seg, 0), 1);
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    hx: (b.x - a.x) / seg,
    hy: (b.y - a.y) / seg,
  };
}
