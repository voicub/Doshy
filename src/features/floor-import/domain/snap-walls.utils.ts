// Snapping the walls already on the plan to measured lines (a scan, a CAD drawing, the lines found in a picture): each wall moves onto the measured line it runs along,
// corners move to where those lines cross, and what moved is listed so the person can see it before applying. Pure. Lengths are metres.
import type { Pt, Room, Wall } from '@/features/plans/domain/plan.model';
import { lineCross, projectOnLine } from './import-geom.utils';
import type { Seg } from './measured-rooms.utils';

export type WallMove = { id: string; from: Seg; to: Seg; shift: number };
export type SnapResult = { walls: Wall[]; moves: WallMove[]; missing: Seg[]; rooms: Room[] };

const ANGLE_TOL = 8 * (Math.PI / 180); // a wall only snaps to a line that runs within this of it
const MIN_OVERLAP = 0.4; // and along at least this share of the wall
const NODE_TOL = 0.02; // wall ends this close are one corner
const MOVED = 0.005; // moves smaller than this are not worth listing
const MIN_MISSING = 0.3; // a measured stretch no wall covers is offered as new only when longer than this
const MAX_WALLS = 1500; // the corner pass is quadratic
const EDGE_TOL = 0.15; // a room edge counts as lying on a wall this close

const angleOf = (s: Seg) => Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x);
const lenOf = (s: Seg) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
const angleGap = (p: Seg, q: Seg) => {
  const d = Math.abs(angleOf(p) - angleOf(q)) % Math.PI;
  return Math.min(d, Math.PI - d);
};

/** The line of `target` the wall runs along (nearest by the distance of its two ends), or null: it must be near-parallel, close and overlap enough. */
function bestLine(
  w: Seg,
  targets: readonly Seg[],
  tol: number,
): { line: Seg; overlap: [number, number] } | null {
  let best: { line: Seg; overlap: [number, number]; cost: number } | null = null;
  for (const t of targets) {
    if (angleGap(w, t) > ANGLE_TOL) continue;
    const len = lenOf(t);
    if (len < 1e-9) continue;
    const [dx, dy] = [(t.b.x - t.a.x) / len, (t.b.y - t.a.y) / len];
    const along = (p: Pt) => (p.x - t.a.x) * dx + (p.y - t.a.y) * dy;
    const across = (p: Pt) => Math.abs(-(p.x - t.a.x) * dy + (p.y - t.a.y) * dx);
    const cost = (across(w.a) + across(w.b)) / 2;
    if (across(w.a) > tol || across(w.b) > tol) continue;
    const [s0, s1] = [Math.min(along(w.a), along(w.b)), Math.max(along(w.a), along(w.b))];
    const ov = Math.min(s1, len) - Math.max(s0, 0);
    if (ov < MIN_OVERLAP * lenOf(w) || (best && best.cost <= cost)) continue;
    best = { line: t, overlap: [Math.max(s0, 0) / len, Math.min(s1, len) / len], cost };
  }
  return best && { line: best.line, overlap: best.overlap };
}

/** One point per corner: the ends of walls within NODE_TOL of each other share an index. */
function nodes(walls: readonly Wall[]): { at: Pt[]; of: [number, number][] } {
  const at: Pt[] = [];
  const idOf = (p: Pt) => {
    const i = at.findIndex((q) => Math.hypot(q.x - p.x, q.y - p.y) <= NODE_TOL);
    if (i >= 0) return i;
    at.push(p);
    return at.length - 1;
  };
  return { at, of: walls.map((w) => [idOf(w.a), idOf(w.b)]) };
}

/** Where a corner goes: the crossing of two different lines its walls snapped to, else the nearest point on the one line it has, else nowhere (stays). */
function movedCorner(p: Pt, lines: Seg[], tol: number): Pt | null {
  let to: Pt | null = null;
  for (let i = 0; i < lines.length && !to; i++)
    for (let j = i + 1; j < lines.length && !to; j++)
      to = lineCross(lines[i].a, lines[i].b, lines[j].a, lines[j].b);
  if (!to && lines[0]) to = projectOnLine(p, lines[0].a, lines[0].b);
  return to && Math.hypot(to.x - p.x, to.y - p.y) <= tol * 1.5 ? to : null;
}

/** The measured stretches along `target` that no matched wall lies on, longer than MIN_MISSING. */
function uncovered(target: Seg, covers: [number, number][]): Seg[] {
  const len = lenOf(target);
  const spans = [...covers].sort((p, q) => p[0] - q[0]);
  const out: Seg[] = [];
  const at = (u: number): Pt => ({
    x: target.a.x + u * (target.b.x - target.a.x),
    y: target.a.y + u * (target.b.y - target.a.y),
  });
  let cur = 0;
  for (const [s, e] of spans) {
    if ((s - cur) * len > MIN_MISSING) out.push({ a: at(cur), b: at(s) });
    cur = Math.max(cur, e);
  }
  if ((1 - cur) * len > MIN_MISSING) out.push({ a: at(cur), b: at(1) });
  return out;
}

/** A room edge follows the wall that lay along it, so rooms keep matching their walls after the walls moved. */
function refitRooms(
  rooms: readonly Room[],
  before: readonly Wall[],
  after: readonly Wall[],
): Room[] {
  return rooms.map((r) => {
    const edge = (vertical: boolean, at: number, from: number, to: number): number | null => {
      for (let i = 0; i < before.length; i++) {
        const [o, n] = [before[i], after[i]];
        const [p, q] = vertical ? [o.a.x, o.b.x] : [o.a.y, o.b.y];
        if (Math.abs(p - at) > EDGE_TOL || Math.abs(q - at) > EDGE_TOL) continue;
        const [s0, s1] = vertical
          ? [o.a.y, o.b.y].sort((u, v) => u - v)
          : [o.a.x, o.b.x].sort((u, v) => u - v);
        if (Math.min(s1, to) - Math.max(s0, from) < 0.4 * (to - from)) continue;
        return vertical ? (n.a.x + n.b.x) / 2 : (n.a.y + n.b.y) / 2;
      }
      return null;
    };
    const [x0, x1, y0, y1] = [r.x, r.x + r.w, r.y, r.y + r.h];
    const [nx0, nx1] = [edge(true, x0, y0, y1) ?? x0, edge(true, x1, y0, y1) ?? x1];
    const [ny0, ny1] = [edge(false, y0, x0, x1) ?? y0, edge(false, y1, x0, x1) ?? y1];
    return nx1 - nx0 < 0.5 || ny1 - ny0 < 0.5
      ? r
      : { ...r, x: nx0, y: ny0, w: nx1 - nx0, h: ny1 - ny0 };
  });
}

/**
 * The plan walls snapped to the `target` lines within `tol` metres. `walls` and `rooms` are the new versions (same order and ids), `moves` what changed
 * (for the list the person reviews), `missing` the measured stretches no wall covers (offered as new walls when asked for).
 */
export function snapWallsTo(
  walls: readonly Wall[],
  rooms: readonly Room[],
  target: readonly Seg[],
  tol: number,
): SnapResult {
  if (walls.length > MAX_WALLS)
    return { walls: [...walls], moves: [], missing: [], rooms: [...rooms] };
  const matches = walls.map((w) => bestLine(w, target, tol));
  const covers = new Map<Seg, [number, number][]>();
  matches.forEach((m) => m && covers.set(m.line, [...(covers.get(m.line) ?? []), m.overlap]));
  const { at, of } = nodes(walls);
  const newAt = at.map((p, n) => {
    const lines = walls.flatMap((_, i) => (of[i].includes(n) ? (matches[i]?.line ?? []) : []));
    return lines.length ? (movedCorner(p, lines, tol) ?? p) : p;
  });
  const next = walls.map((w, i) => ({
    ...w,
    a: { ...newAt[of[i][0]] },
    b: { ...newAt[of[i][1]] },
  }));
  const moves: WallMove[] = [];
  next.forEach((w, i) => {
    const shift = Math.max(
      Math.hypot(w.a.x - walls[i].a.x, w.a.y - walls[i].a.y),
      Math.hypot(w.b.x - walls[i].b.x, w.b.y - walls[i].b.y),
    );
    if (shift >= MOVED)
      moves.push({
        id: w.id,
        from: { a: walls[i].a, b: walls[i].b },
        to: { a: w.a, b: w.b },
        shift,
      });
  });
  const missing = target.flatMap((t) => uncovered(t, covers.get(t) ?? []));
  return { walls: next, moves, missing, rooms: refitRooms(rooms, walls, next) };
}
