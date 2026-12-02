// Rooms from walls: the closed loops that a set of wall lines makes (a planar graph walked face by face), cut into the rectangles a plan room can be
// (a plan room is an axis-aligned rectangle; an L-shaped room is a main rectangle with alcoves that point at it as their `parent`). Pure. Lengths are metres.
import type { Pt } from '@/features/plans/domain/plan.model';
import { lineCross, nearestOnSegment } from './import-geom.utils';

export type Seg = { a: Pt; b: Pt };
export type Rect = { x: number; y: number; w: number; h: number };

const EPS = 0.04; // points this close are one point
const MIN_AREA = 1.0; // a loop smaller than a square metre is a cupboard or a pillar, not a room
const MAX_SEGS = 3000; // splitting at crossings is quadratic
const CELL = 0.5;

type Graph = { pts: Pt[]; adj: Map<number, number[]> };

/** The graph of the walls: every wall cut where another wall crosses or touches it, points within EPS merged. */
function buildGraph(segs: readonly Seg[]): Graph {
  const cuts: number[][] = segs.map(() => [0, 1]); // positions along each wall (0..1) where it is cut
  for (let i = 0; i < segs.length; i++) {
    const si = segs[i];
    for (let j = i + 1; j < segs.length; j++) {
      const sj = segs[j];
      if (
        Math.max(si.a.x, si.b.x) + EPS < Math.min(sj.a.x, sj.b.x) ||
        Math.max(sj.a.x, sj.b.x) + EPS < Math.min(si.a.x, si.b.x) ||
        Math.max(si.a.y, si.b.y) + EPS < Math.min(sj.a.y, sj.b.y) ||
        Math.max(sj.a.y, sj.b.y) + EPS < Math.min(si.a.y, si.b.y)
      )
        continue;
      for (const p of [sj.a, sj.b]) {
        const n = nearestOnSegment(p, si.a, si.b);
        if (n.dist <= EPS) cuts[i].push(n.t);
      }
      for (const p of [si.a, si.b]) {
        const n = nearestOnSegment(p, sj.a, sj.b);
        if (n.dist <= EPS) cuts[j].push(n.t);
      }
      const x = lineCross(si.a, si.b, sj.a, sj.b);
      if (!x) continue;
      const [ni, nj] = [nearestOnSegment(x, si.a, si.b), nearestOnSegment(x, sj.a, sj.b)];
      if (ni.dist <= EPS && nj.dist <= EPS) {
        cuts[i].push(ni.t);
        cuts[j].push(nj.t);
      }
    }
  }
  const pts: Pt[] = [];
  const cells = new Map<string, number[]>();
  const vertex = (p: Pt): number => {
    const [cx, cy] = [Math.round(p.x / CELL), Math.round(p.y / CELL)];
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (const id of cells.get(`${cx + dx},${cy + dy}`) ?? [])
          if (Math.hypot(pts[id].x - p.x, pts[id].y - p.y) <= EPS) return id;
    pts.push(p);
    const key = `${cx},${cy}`;
    cells.set(key, [...(cells.get(key) ?? []), pts.length - 1]);
    return pts.length - 1;
  };
  const adj = new Map<number, number[]>();
  const link = (u: number, v: number) => {
    if (u === v) return;
    const au = adj.get(u) ?? [];
    if (!au.includes(v)) au.push(v);
    adj.set(u, au);
    const av = adj.get(v) ?? [];
    if (!av.includes(u)) av.push(u);
    adj.set(v, av);
  };
  segs.forEach((s, i) => {
    const ts = [...new Set(cuts[i].map((t) => Math.round(t * 1e6) / 1e6))].sort((p, q) => p - q);
    let prev = vertex(s.a);
    for (const t of ts.slice(1)) {
      const next =
        t >= 1
          ? vertex(s.b)
          : vertex({ x: s.a.x + t * (s.b.x - s.a.x), y: s.a.y + t * (s.b.y - s.a.y) });
      link(prev, next);
      prev = next;
    }
  });
  return { pts, adj };
}

/** Takes away the dead ends (a wall stub that closes nothing), over and over, until every point has two ways on. */
function prune(adj: Map<number, number[]>): void {
  const stack = [...adj].filter(([, n]) => n.length < 2).map(([v]) => v);
  while (stack.length) {
    const v = stack.pop() as number;
    for (const u of adj.get(v) ?? []) {
      const nu = (adj.get(u) ?? []).filter((x) => x !== v);
      adj.set(u, nu);
      if (nu.length < 2) stack.push(u);
    }
    adj.delete(v);
  }
}

const areaOf = (r: readonly Pt[]) =>
  r.reduce((s, p, i) => s + (p.x * r[(i + 1) % r.length].y - r[(i + 1) % r.length].x * p.y), 0) / 2;

/** The ring without points that lie on the line between their neighbours. */
function simplify(ring: Pt[]): Pt[] {
  return ring.filter((p, i) => {
    const [a, b] = [ring[(i + ring.length - 1) % ring.length], ring[(i + 1) % ring.length]];
    const cross = (p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x);
    return (
      Math.abs(cross) >
      1e-3 * Math.max(1e-9, Math.hypot(p.x - a.x, p.y - a.y) * Math.hypot(b.x - p.x, b.y - p.y))
    );
  });
}

/** The closed loops the walls make (inner faces only), as rings of points, biggest first. Dead ends are ignored. Null for a drawing of more than 3000 walls. */
export function findFaces(segs: readonly Seg[], minArea = MIN_AREA): Pt[][] | null {
  if (segs.length > MAX_SEGS) return null;
  const { pts, adj } = buildGraph(segs);
  prune(adj);
  const order = new Map<number, number[]>();
  for (const [v, ns] of adj)
    order.set(
      v,
      [...ns].sort(
        (p, q) =>
          Math.atan2(pts[p].y - pts[v].y, pts[p].x - pts[v].x) -
          Math.atan2(pts[q].y - pts[v].y, pts[q].x - pts[v].x),
      ),
    );
  const seen = new Set<string>();
  const faces: Pt[][] = [];
  for (const [u0, ns] of order)
    for (const v0 of ns) {
      if (seen.has(`${u0}>${v0}`)) continue;
      const ring: number[] = [];
      let [u, v] = [u0, v0];
      while (!seen.has(`${u}>${v}`)) {
        seen.add(`${u}>${v}`);
        ring.push(u);
        const around = order.get(v) ?? [];
        const k = around.indexOf(u);
        [u, v] = [v, around[(k - 1 + around.length) % around.length]];
        if (ring.length > 10000) break;
      }
      const poly = simplify(ring.map((id) => pts[id]));
      if (poly.length >= 3 && areaOf(poly) >= minArea) faces.push(poly);
    }
  return faces.sort((p, q) => areaOf(q) - areaOf(p));
}

export const centroidOf = (ring: readonly Pt[]): Pt => ({
  x: ring.reduce((s, p) => s + p.x, 0) / ring.length,
  y: ring.reduce((s, p) => s + p.y, 0) / ring.length,
});

/** Is the point inside the ring (even-odd)? */
export function inRing(p: Pt, ring: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i], ring[j]];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  }
  return inside;
}

/**
 * A ring as plan rooms. A ring with only level and upright edges is cut into rectangles (a rectangle gives one; an L gives two; the biggest comes first).
 * A slanted ring becomes its bounding box when it fills at least 80 percent of it, else null (a plan room cannot be slanted).
 */
export function ringToRects(ring: readonly Pt[], tol = EPS * 2): Rect[] | null {
  const flat = ring.every((p, i) => {
    const q = ring[(i + 1) % ring.length];
    return Math.abs(p.x - q.x) <= tol || Math.abs(p.y - q.y) <= tol;
  });
  const [x0, x1] = [Math.min(...ring.map((p) => p.x)), Math.max(...ring.map((p) => p.x))];
  const [y0, y1] = [Math.min(...ring.map((p) => p.y)), Math.max(...ring.map((p) => p.y))];
  const box: Rect = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  if (!flat) return areaOf(ring) / (box.w * box.h) >= 0.8 ? [box] : null;
  const ys = [...new Set(ring.map((p) => p.y))]
    .sort((p, q) => p - q)
    .filter((y, i, all) => i === 0 || y - all[i - 1] > tol);
  const bands: { y0: number; y1: number; xs: number[] }[] = [];
  for (let k = 0; k + 1 < ys.length; k++) {
    const mid = (ys[k] + ys[k + 1]) / 2;
    const xs: number[] = [];
    for (let i = 0; i < ring.length; i++) {
      const [a, b] = [ring[i], ring[(i + 1) % ring.length]];
      if (Math.abs(a.x - b.x) <= tol && Math.min(a.y, b.y) < mid && Math.max(a.y, b.y) > mid)
        xs.push((a.x + b.x) / 2);
    }
    bands.push({ y0: ys[k], y1: ys[k + 1], xs: xs.sort((p, q) => p - q) });
  }
  const open: (Rect & { x1: number })[] = [];
  const rects: Rect[] = [];
  for (const band of bands)
    for (let i = 0; i + 1 < band.xs.length; i += 2) {
      const [l, r] = [band.xs[i], band.xs[i + 1]];
      const run = open.find(
        (o) =>
          Math.abs(o.x - l) <= tol &&
          Math.abs(o.x1 - r) <= tol &&
          Math.abs(o.y + o.h - band.y0) <= tol,
      );
      if (run) run.h = band.y1 - run.y;
      else {
        const fresh = { x: l, y: band.y0, w: r - l, h: band.y1 - band.y0, x1: r };
        open.push(fresh);
        rects.push(fresh);
      }
    }
  return rects
    .map(({ x, y, w, h }) => ({ x, y, w, h }))
    .filter((r) => r.w > tol && r.h > tol)
    .sort((p, q) => q.w * q.h - p.w * p.h);
}
