// Tidying walls read from a drawing so they behave like plan walls: straight, no duplicates, one wall per line, corners that meet, and (optionally) the two
// outlines of a thick CAD wall collapsed to its centre line. Pure. Lengths are metres.
import type { Pt } from '@/features/plans/domain/plan.model';
import type { MWall } from './floor-import.model';
import { lineCross } from './import-geom.utils';

export type CleanOptions = {
  /** Lines closer than this (m) are one line. */
  tol?: number;
  /** Walls shorter than this (m) after merging are dropped. */
  minLen?: number;
  /** Collapse pairs of parallel lines up to this far apart (m) into their centre line; null leaves them. */
  doubleMax?: number | null;
};

export const CLEAN_DEFAULTS = { tol: 0.03, minLen: 0.1, doubleMax: null as number | null };
const AXIS_DEG = 0.8; // a wall this close to level or upright is made exactly so (plan rooms are square to the axes)
const ANGLE_TOL = 0.6 * (Math.PI / 180); // two walls this close in direction are parallel
const DOUBLE_MIN = 0.04; // closer than this they are one line drawn twice, not two faces of a wall
const JOIN_TOL = 0.1; // ends this close meet at one point
const MAX_JOIN = 4000; // the end-joining pass is quadratic: past this many walls it is skipped
const CAP_FACTOR = 1.5; // with double lines on, anything shorter than this times the wall thickness is an end cap

/** A wall as a line: direction `th` in [0, pi), offset `rho` along the normal (dy, -dx), and its extent `s0..s1` along the direction. */
type Ln = { th: number; rho: number; s0: number; s1: number; layer?: string };

function toLine(w: MWall): Ln {
  let th = Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x);
  if (th < 0) th += Math.PI;
  if (th >= Math.PI - 1e-12) th = 0;
  const [dx, dy] = [Math.cos(th), Math.sin(th)];
  const [sa, sb] = [w.a.x * dx + w.a.y * dy, w.b.x * dx + w.b.y * dy];
  const rho = (-w.a.y * dx + w.a.x * dy - w.b.y * dx + w.b.x * dy) / 2;
  return { th, rho, s0: Math.min(sa, sb), s1: Math.max(sa, sb), layer: w.layer };
}

function fromLine(l: Ln): MWall {
  const [dx, dy] = [Math.cos(l.th), Math.sin(l.th)];
  const at = (s: number): Pt => ({ x: s * dx + l.rho * dy, y: s * dy - l.rho * dx });
  return { a: at(l.s0), b: at(l.s1), ...(l.layer ? { layer: l.layer } : {}) };
}

/** Level and upright walls made exactly level and upright. */
function squareUp(w: MWall): MWall {
  const deg = Math.abs((Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI);
  if (deg < AXIS_DEG || deg > 180 - AXIS_DEG) {
    const y = (w.a.y + w.b.y) / 2;
    return { ...w, a: { x: w.a.x, y }, b: { x: w.b.x, y } };
  }
  if (Math.abs(deg - 90) < AXIS_DEG) {
    const x = (w.a.x + w.b.x) / 2;
    return { ...w, a: { x, y: w.a.y }, b: { x, y: w.b.y } };
  }
  return w;
}

/** Walls on one line (same direction and offset within `tol`) whose spans touch or overlap become one wall. */
function mergeLines(lines: Ln[], tol: number): Ln[] {
  const byAngle = [...lines].sort((p, q) => p.th - q.th);
  const groups: Ln[][] = [];
  for (const l of byAngle) {
    const g = groups.at(-1);
    if (g && l.th - g[0].th <= ANGLE_TOL) g.push(l);
    else groups.push([l]);
  }
  const out: Ln[] = [];
  for (const g of groups) {
    const th = g.reduce((s, l) => s + l.th, 0) / g.length;
    let run: Ln[] = [];
    const flush = () => {
      if (!run.length) return;
      const rho = run.reduce((s, l) => s + l.rho, 0) / run.length;
      const spans = run.sort((p, q) => p.s0 - q.s0);
      let cur = { ...spans[0], th, rho };
      for (const l of spans.slice(1)) {
        if (l.s0 <= cur.s1 + tol) cur.s1 = Math.max(cur.s1, l.s1);
        else {
          out.push(cur);
          cur = { ...l, th, rho };
        }
      }
      out.push(cur);
      run = [];
    };
    for (const l of g.sort((p, q) => p.rho - q.rho)) {
      if (run.length && l.rho - run[run.length - 1].rho > tol) flush();
      run.push(l);
    }
    flush();
  }
  return out;
}

type Pair = { i: number; j: number; gap: number };

/** Pairs of parallel lines `DOUBLE_MIN..max` apart that run alongside each other for at least half of the shorter one, nearest first, each line in at most one pair. */
function doublePairs(lines: readonly Ln[], max: number): Pair[] {
  const found: Pair[] = [];
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) {
      const [p, q] = [lines[i], lines[j]];
      const dth = Math.abs(p.th - q.th);
      if (Math.min(dth, Math.PI - dth) > ANGLE_TOL) continue;
      const gap = Math.abs(p.rho - q.rho);
      if (gap < DOUBLE_MIN || gap > max) continue;
      const shorter = Math.min(p.s1 - p.s0, q.s1 - q.s0);
      if (Math.min(p.s1, q.s1) - Math.max(p.s0, q.s0) >= 0.5 * shorter) found.push({ i, j, gap });
    }
  found.sort((p, q) => p.gap - q.gap);
  const used = new Set<number>();
  return found.filter((f) => {
    if (used.has(f.i) || used.has(f.j)) return false;
    used.add(f.i).add(f.j);
    return true;
  });
}

/** The share (0..1) of the total wall length that has a partner line alongside it: high means the drawing shows thick walls as two outlines. */
export function doubleLineShare(walls: readonly MWall[], max = 0.4): number {
  const lines = mergeLines(walls.map(toLine), CLEAN_DEFAULTS.tol);
  if (lines.length < 2 || lines.length > MAX_JOIN) return 0;
  const total = lines.reduce((s, l) => s + l.s1 - l.s0, 0);
  const paired = doublePairs(lines, max).reduce(
    (s, f) => s + lines[f.i].s1 - lines[f.i].s0 + lines[f.j].s1 - lines[f.j].s0,
    0,
  );
  return total > 0 ? paired / total : 0;
}

/** Each pair becomes its centre line (ends averaged, so the corners of an L meet at the centres); the rest stay. Short pieces are end caps and go. */
function collapseDouble(lines: Ln[], max: number): Ln[] {
  const pairs = doublePairs(lines, max);
  const used = new Set(pairs.flatMap((p) => [p.i, p.j]));
  const merged: Ln[] = pairs.map(({ i, j }) => {
    const [p, q] = [lines[i], lines[j]];
    return {
      th: p.th,
      rho: (p.rho + q.rho) / 2,
      s0: (p.s0 + q.s0) / 2,
      s1: (p.s1 + q.s1) / 2,
      layer: p.layer,
    };
  });
  const cap = max * CAP_FACTOR;
  return [...merged, ...lines.filter((l, k) => !used.has(k) && l.s1 - l.s0 > cap)];
}

/** Ends that nearly meet meet exactly; an end that lands on the side of another wall slides onto it. Quadratic, so only for drawings of a few thousand walls. */
function joinEnds(walls: MWall[]): MWall[] {
  const out = walls.map((w) => ({ ...w, a: { ...w.a }, b: { ...w.b } }));
  const ends: Pt[] = walls.flatMap((w) => [w.a, w.b]);
  const pts: Pt[] = out.flatMap((w) => [w.a, w.b]);
  for (let i = 0; i < pts.length; i++) {
    const near = ends
      .map((q, n) => (Math.hypot(q.x - ends[i].x, q.y - ends[i].y) <= JOIN_TOL ? n : -1))
      .filter((n) => n >= 0);
    if (near.length > 1) {
      const mean = {
        x: near.reduce((s, n) => s + ends[n].x, 0) / near.length,
        y: near.reduce((s, n) => s + ends[n].y, 0) / near.length,
      };
      // two walls turning a corner meet where their lines cross (so both stay straight), anything else at the mean
      const [w1, w2] = near.length === 2 ? [walls[near[0] >> 1], walls[near[1] >> 1]] : [];
      const cross = w1 && w2 && w1 !== w2 ? lineCross(w1.a, w1.b, w2.a, w2.b) : null;
      const at = cross && Math.hypot(cross.x - mean.x, cross.y - mean.y) <= JOIN_TOL ? cross : mean;
      [pts[i].x, pts[i].y] = [at.x, at.y];
      continue;
    }
    for (let k = 0; k < out.length; k++) {
      if (k === i >> 1) continue;
      const w = out[k];
      const [dx, dy] = [w.b.x - w.a.x, w.b.y - w.a.y];
      const len2 = dx * dx + dy * dy;
      if (len2 < 1e-12) continue;
      const t = ((pts[i].x - w.a.x) * dx + (pts[i].y - w.a.y) * dy) / len2;
      if (t <= 0 || t >= 1) continue;
      const [px, py] = [w.a.x + t * dx, w.a.y + t * dy];
      if (Math.hypot(px - pts[i].x, py - pts[i].y) <= JOIN_TOL) {
        [pts[i].x, pts[i].y] = [px, py];
        break;
      }
    }
  }
  return out.filter((w) => Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) > 1e-6);
}

/** The tidied walls and a plain-word note per thing that was done. */
export function cleanWalls(
  walls: readonly MWall[],
  options: CleanOptions = {},
): { walls: MWall[]; notes: string[] } {
  const { tol, minLen, doubleMax } = { ...CLEAN_DEFAULTS, ...options };
  const notes: string[] = [];
  const squared = walls
    .filter(
      (w) =>
        [w.a.x, w.a.y, w.b.x, w.b.y].every(Number.isFinite) &&
        Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) > 1e-6,
    )
    .map(squareUp);
  let lines = mergeLines(squared.map(toLine), tol);
  if (doubleMax) {
    const before = lines.length;
    lines = collapseDouble(lines, doubleMax);
    if (lines.length < before)
      notes.push('Walls drawn as two lines were turned into single walls.');
  }
  lines = lines.filter((l) => l.s1 - l.s0 >= minLen);
  let out = lines.map(fromLine);
  if (out.length <= MAX_JOIN) out = joinEnds(out);
  else notes.push('The drawing is large, so corners were not joined automatically.');
  if (squared.length !== out.length)
    notes.push(
      `${squared.length} lines became ${out.length} walls (duplicates, overlaps and tiny pieces were merged).`,
    );
  return { walls: out, notes };
}
