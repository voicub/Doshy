// Small geometry shared by the file parsers and the import builder: curves as straight pieces, transforms of a measured drawing. Pure; all lengths in whatever unit the caller uses.
import type { Pt } from '@/features/plans/domain/plan.model';
import type { MWall, Measured } from './floor-import.model';

const RAD = Math.PI / 180;
/** A curve is drawn as straight pieces turning at most this much each (a 90 degree corner arc becomes six pieces). */
export const ARC_STEP_DEG = 15;

/** Points along an arc about `c` from angle `a0` to `a1` (radians, counter-clockwise when a1 > a0), both ends included. */
export function arcPoints(c: Pt, r: number, a0: number, a1: number): Pt[] {
  const sweep = a1 - a0;
  const n = Math.max(1, Math.ceil(Math.abs(sweep) / (ARC_STEP_DEG * RAD)));
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (sweep * i) / n;
    out.push({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
  }
  return out;
}

/** The points of a DXF polyline segment from `p` to `q` with the given bulge (tan of a quarter of the arc's angle; positive = counter-clockwise). No bulge: just the two ends. */
export function bulgePoints(p: Pt, q: Pt, bulge: number): Pt[] {
  if (!bulge || !Number.isFinite(bulge)) return [p, q];
  const chord = Math.hypot(q.x - p.x, q.y - p.y);
  if (chord < 1e-12) return [p, q];
  const theta = 4 * Math.atan(bulge); // signed included angle
  const r = chord / (2 * Math.sin(Math.abs(theta) / 2));
  const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  const h = r * Math.cos(theta / 2); // distance from the chord to the centre
  const [nx, ny] = [-(q.y - p.y) / chord, (q.x - p.x) / chord]; // left normal of p -> q
  const sign = bulge > 0 ? 1 : -1;
  const c = { x: mid.x + sign * nx * h, y: mid.y + sign * ny * h };
  const a0 = Math.atan2(p.y - c.y, p.x - c.x);
  return arcPoints(c, r, a0, a0 + theta);
}

/** Walls along a run of points (closed: the last joins the first). */
export function wallsOfRun(pts: readonly Pt[], closed: boolean, layer?: string): MWall[] {
  const out: MWall[] = [];
  for (let i = 0; i + 1 < pts.length; i++)
    out.push({ a: pts[i], b: pts[i + 1], ...(layer ? { layer } : {}) });
  if (closed && pts.length > 2)
    out.push({ a: pts[pts.length - 1], b: pts[0], ...(layer ? { layer } : {}) });
  return out;
}

/** A similarity transform: scale, then turn (degrees, clockwise on a y-down plan), then move. */
export type Xform = { scale: number; turn: number; dx: number; dy: number };
export const IDENTITY: Xform = { scale: 1, turn: 0, dx: 0, dy: 0 };

export function applyXform(t: Xform, p: Pt): Pt {
  const [c, s] = [Math.cos(t.turn * RAD), Math.sin(t.turn * RAD)];
  const [x, y] = [p.x * t.scale, p.y * t.scale];
  return { x: x * c - y * s + t.dx, y: x * s + y * c + t.dy };
}

/** The measured drawing through `t`: points moved, lengths scaled, object and opening turns advanced. */
export function transformMeasured(m: Measured, t: Xform): Measured {
  const pt = (p: Pt) => applyXform(t, p);
  return {
    walls: m.walls.map((w) => ({ ...w, a: pt(w.a), b: pt(w.b) })),
    openings: m.openings.map((o) => ({
      ...o,
      at: pt(o.at),
      width: o.width * t.scale,
      ...(o.sill !== undefined ? { sill: o.sill * t.scale } : {}),
      ...(o.height !== undefined ? { height: o.height * t.scale } : {}),
      ...(o.angle !== undefined ? { angle: o.angle + t.turn * RAD } : {}),
    })),
    rooms: m.rooms.map((r) => ({ ...r, poly: r.poly.map(pt) })),
    objects: m.objects.map((o) => ({
      ...o,
      at: pt(o.at),
      rot: o.rot + t.turn,
      w: o.w * t.scale,
      d: o.d * t.scale,
      h: o.h * t.scale,
      ...(o.elev !== undefined ? { elev: o.elev * t.scale } : {}),
    })),
  };
}

export type Box = { x0: number; y0: number; x1: number; y1: number };

/** The box around the walls, or null when there are none. */
export function wallsBox(walls: readonly MWall[]): Box | null {
  if (!walls.length) return null;
  const b: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const w of walls)
    for (const p of [w.a, w.b]) {
      b.x0 = Math.min(b.x0, p.x);
      b.y0 = Math.min(b.y0, p.y);
      b.x1 = Math.max(b.x1, p.x);
      b.y1 = Math.max(b.y1, p.y);
    }
  return b;
}

/** The angle (degrees, 0..90 exclusive of 90) the walls mostly run at, weighting each by its length; 0 for a drawing already square to the axes. */
export function dominantAngle(walls: readonly MWall[]): number {
  let [sx, sy] = [0, 0];
  for (const w of walls) {
    const [dx, dy] = [w.b.x - w.a.x, w.b.y - w.a.y];
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) continue;
    const a = Math.atan2(dy, dx) * 4; // fold the four right angles onto one
    sx += len * Math.cos(a);
    sy += len * Math.sin(a);
  }
  if (Math.hypot(sx, sy) < 1e-9) return 0;
  const deg = Math.atan2(sy, sx) / 4 / RAD; // -45 .. 45
  return Math.abs(deg) < 1e-6 ? 0 : deg;
}

/** Where the infinite lines through p1-p2 and q1-q2 cross, or null when they are (nearly) parallel. */
export function lineCross(p1: Pt, p2: Pt, q1: Pt, q2: Pt): Pt | null {
  const [rx, ry] = [p2.x - p1.x, p2.y - p1.y];
  const [sx, sy] = [q2.x - q1.x, q2.y - q1.y];
  const den = rx * sy - ry * sx;
  const norm = Math.hypot(rx, ry) * Math.hypot(sx, sy);
  if (norm < 1e-12 || Math.abs(den) < 1e-3 * norm) return null;
  const t = ((q1.x - p1.x) * sy - (q1.y - p1.y) * sx) / den;
  return { x: p1.x + t * rx, y: p1.y + t * ry };
}

/** The point of the segment a-b nearest to p, and how far along it (0..1). */
export function nearestOnSegment(p: Pt, a: Pt, b: Pt): { pt: Pt; t: number; dist: number } {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const len2 = dx * dx + dy * dy;
  const t =
    len2 < 1e-18 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  const pt = { x: a.x + t * dx, y: a.y + t * dy };
  return { pt, t, dist: Math.hypot(p.x - pt.x, p.y - pt.y) };
}

/** The point of the infinite line through a and b nearest to p. */
export function projectOnLine(p: Pt, a: Pt, b: Pt): Pt {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-18) return a;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  return { x: a.x + t * dx, y: a.y + t * dy };
}
