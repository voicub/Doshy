// SVG path data (`d`) turned into runs of straight pieces: curves and elliptical arcs are sampled. Pure, linear in the text length, stops quietly at the first bad token.
import type { Pt } from '@/features/plans/domain/plan.model';

export type Run = { pts: Pt[]; closed: boolean };

const MAX_PIECES = 16;
const ARGC: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 };
const NUM = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
const isSep = (c: string) => c === ' ' || c === ',' || c === '\n' || c === '\t' || c === '\r';
const isLetter = (c: string) => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');

const lerp = (a: Pt, b: Pt, t: number): Pt => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/** Points along a Bezier curve from `p0` (not included) to the last control point (included), through de Casteljau. */
function bezier(ctrl: readonly Pt[], pieces: number): Pt[] {
  const out: Pt[] = [];
  for (let k = 1; k <= pieces; k++) {
    let level = [...ctrl];
    while (level.length > 1) level = level.slice(1).map((p, i) => lerp(level[i], p, k / pieces));
    out.push(level[0]);
  }
  return out;
}

const turn = (ux: number, uy: number, vx: number, vy: number) =>
  Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);

/** Points of an SVG elliptical arc from `p0` (not included) to `p1` (included), by the endpoint-to-centre conversion in the SVG spec. */
function arcTo(
  p0: Pt,
  rxIn: number,
  ryIn: number,
  phiDeg: number,
  large: boolean,
  sweep: boolean,
  p1: Pt,
): Pt[] {
  let [rx, ry] = [Math.abs(rxIn), Math.abs(ryIn)];
  if (p0.x === p1.x && p0.y === p1.y) return [];
  if (!rx || !ry) return [p1];
  const phi = (phiDeg * Math.PI) / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const [dx, dy] = [(p0.x - p1.x) / 2, (p0.y - p1.y) / 2];
  const [xp, yp] = [cos * dx + sin * dy, -sin * dx + cos * dy];
  const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lambda > 1) [rx, ry] = [rx * Math.sqrt(lambda), ry * Math.sqrt(lambda)];
  const den = rx * rx * yp * yp + ry * ry * xp * xp;
  const coef = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - den) / den));
  const [cxp, cyp] = [(coef * rx * yp) / ry, (-coef * ry * xp) / rx];
  const [cx, cy] = [
    cos * cxp - sin * cyp + (p0.x + p1.x) / 2,
    sin * cxp + cos * cyp + (p0.y + p1.y) / 2,
  ];
  const [ux, uy] = [(xp - cxp) / rx, (yp - cyp) / ry];
  const theta = turn(1, 0, ux, uy);
  let delta = turn(ux, uy, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  else if (sweep && delta < 0) delta += 2 * Math.PI;
  const pieces = Math.min(MAX_PIECES, Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 8))));
  const out: Pt[] = [];
  for (let k = 1; k < pieces; k++) {
    const a = theta + (delta * k) / pieces;
    out.push({
      x: cos * rx * Math.cos(a) - sin * ry * Math.sin(a) + cx,
      y: sin * rx * Math.cos(a) + cos * ry * Math.sin(a) + cy,
    });
  }
  out.push(p1);
  return out;
}

/** The runs a path draws, and how many curves and arcs were flattened along the way. */
export function pathRuns(d: string): { runs: Run[]; curves: number } {
  const runs: Run[] = [];
  let curves = 0;
  let i = 0;
  let cmd = '';
  let started = false;
  let cur: Pt = { x: 0, y: 0 };
  let start = cur;
  let sub: Pt[] | null = null;
  let lastCubic: Pt | null = null;
  let lastQuad: Pt | null = null;

  const flush = (closed: boolean) => {
    if (sub && sub.length > 1) runs.push({ pts: sub, closed });
    sub = null;
  };
  const skipSeps = () => {
    while (i < d.length && isSep(d[i])) i++;
  };
  const readNum = (): number | null => {
    skipSeps();
    NUM.lastIndex = i;
    const m = NUM.exec(d);
    if (!m) return null;
    i = NUM.lastIndex;
    return Number(m[0]);
  };
  // Arc flags are a single 0 or 1 and may be written with no separator ("a1 1 0 011 1").
  const readFlag = (): number | null => {
    skipSeps();
    const c = d[i];
    if (c !== '0' && c !== '1') return null;
    i++;
    return Number(c);
  };

  while (true) {
    skipSeps();
    if (i >= d.length) break;
    if (isLetter(d[i])) {
      cmd = d[i++];
      if (cmd === 'Z' || cmd === 'z') {
        flush(true);
        cur = start;
        lastCubic = lastQuad = null;
        cmd = '';
        continue;
      }
    } else if (!cmd) break;
    const upper = cmd.toUpperCase();
    const count = ARGC[upper];
    if (!count) break;
    const v: number[] = [];
    for (let k = 0; k < count; k++) {
      const n = upper === 'A' && (k === 3 || k === 4) ? readFlag() : readNum();
      if (n === null) break;
      v.push(n);
    }
    if (v.length < count) break;
    const rel = cmd !== upper;
    const [ox, oy] = rel ? [cur.x, cur.y] : [0, 0];
    if (upper === 'M') {
      flush(false);
      cur = start = { x: v[0] + ox, y: v[1] + oy };
      sub = [cur];
      started = true;
      lastCubic = lastQuad = null;
      cmd = rel ? 'l' : 'L';
      continue;
    }
    if (!started) break;
    if (!sub) sub = [cur];
    const target = (x: number, y: number): Pt => ({ x: x + ox, y: y + oy });
    let pts: Pt[];
    let [nextCubic, nextQuad]: (Pt | null)[] = [null, null];
    if (upper === 'L') pts = [target(v[0], v[1])];
    else if (upper === 'H') pts = [{ x: v[0] + ox, y: cur.y }];
    else if (upper === 'V') pts = [{ x: cur.x, y: v[0] + oy }];
    else if (upper === 'C' || upper === 'S') {
      const [c1, c2, end]: Pt[] =
        upper === 'C'
          ? [target(v[0], v[1]), target(v[2], v[3]), target(v[4], v[5])]
          : [
              lastCubic ? { x: 2 * cur.x - lastCubic.x, y: 2 * cur.y - lastCubic.y } : cur,
              target(v[0], v[1]),
              target(v[2], v[3]),
            ];
      pts = bezier([cur, c1, c2, end], MAX_PIECES);
      nextCubic = c2;
      curves++;
    } else if (upper === 'Q' || upper === 'T') {
      const end = target(upper === 'Q' ? v[2] : v[0], upper === 'Q' ? v[3] : v[1]);
      const reflected: Pt = lastQuad
        ? { x: 2 * cur.x - lastQuad.x, y: 2 * cur.y - lastQuad.y }
        : cur;
      const c1: Pt = upper === 'Q' ? target(v[0], v[1]) : reflected;
      pts = bezier([cur, c1, end], MAX_PIECES / 2);
      nextQuad = c1;
      curves++;
    } else {
      pts = arcTo(cur, v[0], v[1], v[2], v[3] === 1, v[4] === 1, target(v[5], v[6]));
      curves++;
    }
    lastCubic = nextCubic;
    lastQuad = nextQuad;
    if (pts.length) {
      sub.push(...pts);
      cur = pts[pts.length - 1];
    }
  }
  flush(false);
  return { runs, curves };
}
