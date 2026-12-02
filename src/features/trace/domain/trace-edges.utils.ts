// Straight lines in a picture of a floor plan, at any angle: the edges of the picture (Sobel), thinned, then a Hough vote for the lines they lie on, then each line
// cut into the runs that really are drawn (a door gap stays a gap). Not a CAD import: it only gives wall ends something to lock onto. Pure: RGBA pixels in,
// segments out in image pixels. The work comes in small `step()`s so the browser can keep drawing.
import type { Pt } from '@/features/plans/domain/plan.model';
import type { TracePixels } from '@/features/trace/domain/trace-import.model';
import type { Points } from '@/features/trace/domain/trace-edge-fit.utils';
import {
  NEAR,
  RAD,
  SPREAD,
  TURN,
  WIDE,
  refit,
  runsOf,
} from '@/features/trace/domain/trace-edge-fit.utils';

/** A straight line in image pixels (x right, y down), the stretch of it that is drawn. `strength`: its length times how solid it is. */
export type EdgeLine = { x1: number; y1: number; x2: number; y2: number; strength: number };
export type EdgeOptions = { maxLines?: number; minLengthFrac?: number };
export type EdgeJob = {
  readonly done: boolean;
  /** 0..1, roughly. */
  readonly progress: number;
  /** Do a small piece of the work. */
  step: () => void;
  /** The lines found, strongest first; only once `done`. */
  result: () => EdgeLine[];
};

const WORK = 1 << 18; // work per `step()`
const MAX_SIDE = 1024; // the picture is looked at no bigger than this
const FLAT = 24; // a gradient weaker than this is paper, not an edge (a step of 6 grey levels)
const MIN_EDGE = 80; // and an edge needs at least a step of 20 grey levels, so a blank or faint page gives nothing
const TOP_SHARE = 0.06; // of the pixels that are not flat, the strongest share counts as edge
const MAX_POINTS = 150000;

const MIN_DENSITY = 0.35; // edge points per pixel of a run; a real edge has about one, chance alignments in noise far fewer
const AXIS_DEG = 1.5;
const PEAK_THETA = 3; // a vote peak is the highest within these bins around it
const PEAK_RHO = 2;
const CANDIDATES = 3; // peaks looked at per line asked for
const DEFAULT_MAX_LINES = 80;
const DEFAULT_MIN_LENGTH = 0.05; // of the longest side
const STAGES = 7; // 0 grey, 1 gradient, 2 edge points, 3 votes, 4 peaks, 5 fits, 6 tidy

const COS = Float64Array.from({ length: TURN + 2 * SPREAD }, (_, i) =>
  Math.cos((i - SPREAD) * RAD),
);
const SIN = Float64Array.from({ length: TURN + 2 * SPREAD }, (_, i) =>
  Math.sin((i - SPREAD) * RAD),
);
const NOTHING: EdgeJob = { done: true, progress: 1, step: () => {}, result: () => [] };

/** Lightness 0..255 of pixel `i` (index into the RGBA bytes), weighted as in trace-detect.utils; a see-through pixel counts as white paper. */
function grayAt(d: Uint8ClampedArray, i: number): number {
  const g = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  const a = d[i + 3];
  return a === 255 ? g : (255 - ((255 - g) * a) / 255) | 0;
}

type Peak = { t: number; r: number; v: number };

/** Two lines that are one: nearly parallel, one on the other, and overlapping along most of the shorter. */
function sameLine(k: EdgeLine, l: EdgeLine, tol: number): boolean {
  const [kx, ky] = [k.x2 - k.x1, k.y2 - k.y1];
  const [lx, ly] = [l.x2 - l.x1, l.y2 - l.y1];
  const [kl, ll] = [Math.hypot(kx, ky), Math.hypot(lx, ly)];
  if (Math.abs(kx * ly - ky * lx) > Math.sin(3 * RAD) * kl * ll) return false;
  const off = (x: number, y: number) => Math.abs((x - k.x1) * ky - (y - k.y1) * kx) / kl;
  if (off(l.x1, l.y1) > tol || off(l.x2, l.y2) > tol) return false;
  const at = (x: number, y: number) => ((x - k.x1) * kx + (y - k.y1) * ky) / kl;
  const [a, b] = [at(l.x1, l.y1), at(l.x2, l.y2)].sort((u, v) => u - v);
  return Math.min(kl, b) - Math.max(0, a) >= 0.5 * ll;
}

/** A line within AXIS_DEG of level or upright is made exactly so. */
function onAxis(l: EdgeLine): EdgeLine {
  const deg = Math.atan2(Math.abs(l.y2 - l.y1), Math.abs(l.x2 - l.x1)) / RAD;
  if (deg <= AXIS_DEG) return { ...l, y1: (l.y1 + l.y2) / 2, y2: (l.y1 + l.y2) / 2 };
  if (deg >= 90 - AXIS_DEG) return { ...l, x1: (l.x1 + l.x2) / 2, x2: (l.x1 + l.x2) / 2 };
  return l;
}

/** Strongest first, a line already covered by a stronger one left out, at most `max`, level and upright ones made exact. */
function tidy(lines: EdgeLine[], max: number, tol: number): EdgeLine[] {
  const kept: EdgeLine[] = [];
  for (const l of [...lines].sort((p, q) => q.strength - p.strength)) {
    if (kept.length >= max) break;
    if (!kept.some((k) => sameLine(k, l, tol))) kept.push(l);
  }
  return kept.map(onAxis);
}

/** Starts looking for lines in `pixels`. Call `step()` until `done`, then take `result()`. */
export function edgeJob(pixels: TracePixels, opts: EdgeOptions = {}): EdgeJob {
  const { data, w, h } = pixels;
  const f = Math.max(1, Math.max(w, h) / MAX_SIDE);
  const [w2, h2] = [Math.floor(w / f), Math.floor(h / f)];
  if (!Number.isInteger(w) || !Number.isInteger(h) || w2 < 3 || h2 < 3 || data.length < w * h * 4)
    return NOTHING;
  const maxLines = Math.max(1, opts.maxLines ?? DEFAULT_MAX_LINES);
  const minLen = (opts.minLengthFrac ?? DEFAULT_MIN_LENGTH) * Math.max(w2, h2);
  const [sx, sy] = [w / w2, h / h2];
  const size = w2 * h2;
  const diag = Math.ceil(Math.hypot(w2, h2));
  const rw = 2 * diag + 1;
  const xb = Int32Array.from({ length: w2 + 1 }, (_, i) => (i === w2 ? w : Math.floor(i * sx)));
  const yb = Int32Array.from({ length: h2 + 1 }, (_, i) => (i === h2 ? h : Math.floor(i * sy)));
  const gray = new Float32Array(size);
  const gx = new Float32Array(size);
  const gy = new Float32Array(size);
  const mag = new Float32Array(size);
  const hist = new Uint32Array(1500);
  const pts: Points = {
    xs: new Int16Array(size),
    ys: new Int16Array(size),
    th: new Int16Array(size),
    n: 0,
    weight: 1,
  };
  let acc = new Int32Array(0);
  let [threshold, maxVotes] = [0, 0];
  let peaks: Peak[] = [];
  let raw: EdgeLine[] = [];
  let found: EdgeLine[] = [];
  let [stage, pos, total] = [0, 0, h2];
  const go = (next: number, count: number) => ([stage, pos, total] = [next, 0, count]);
  const finish = (lines: EdgeLine[]) => {
    found = lines;
    go(STAGES, 1);
  };
  const upTo = (rows: number) => Math.min(total, pos + rows);

  const stepGray = () => {
    const rows = Math.max(1, Math.floor(WORK / (w * sy)));
    for (let y = pos; y < upTo(rows); y++)
      for (let x = 0; x < w2; x++) {
        let sum = 0;
        for (let yy = yb[y]; yy < yb[y + 1]; yy++)
          for (let xx = xb[x]; xx < xb[x + 1]; xx++) sum += grayAt(data, (yy * w + xx) * 4);
        gray[y * w2 + x] = sum / ((xb[x + 1] - xb[x]) * (yb[y + 1] - yb[y]));
      }
    pos += rows;
    if (pos >= h2) go(1, h2);
  };

  const stepGradient = () => {
    const rows = Math.max(1, Math.floor(WORK / w2));
    for (let y = Math.max(1, pos); y < Math.min(h2 - 1, upTo(rows)); y++)
      for (let x = 1, i = y * w2 + 1; x < w2 - 1; x++, i++) {
        const g = gray;
        const dx =
          g[i - w2 + 1] +
          2 * g[i + 1] +
          g[i + w2 + 1] -
          g[i - w2 - 1] -
          2 * g[i - 1] -
          g[i + w2 - 1];
        const dy =
          g[i + w2 - 1] +
          2 * g[i + w2] +
          g[i + w2 + 1] -
          g[i - w2 - 1] -
          2 * g[i - w2] -
          g[i - w2 + 1];
        [gx[i], gy[i], mag[i]] = [dx, dy, Math.hypot(dx, dy)];
        hist[Math.min(1499, mag[i] | 0)]++;
      }
    pos += rows;
    if (pos < h2) return;
    let [flat, tail, edge] = [0, 0, 1499];
    for (let b = FLAT; b < hist.length; b++) flat += hist[b];
    for (; edge > FLAT && tail < TOP_SHARE * flat; edge--) tail += hist[edge];
    let top = 1499;
    while (top > FLAT && !hist[top]) top--;
    // never above half the strongest edge: in a clean drawing with a little noise the top share alone would cut the walls to dashes
    threshold = Math.max(MIN_EDGE, Math.min(edge + 1, top >> 1));
    if (flat === 0) return finish([]);
    go(2, h2);
  };

  /** Keeps the points that are the strongest across the edge (not just along it), so an edge is one pixel wide. */
  const stepPoints = () => {
    const rows = Math.max(1, Math.floor(WORK / w2));
    for (let y = Math.max(1, pos); y < Math.min(h2 - 1, upTo(rows)); y++)
      for (let x = 1, i = y * w2 + 1; x < w2 - 1; x++, i++) {
        const m = mag[i];
        if (m < threshold) continue;
        const [ax, ay] = [Math.abs(gx[i]), Math.abs(gy[i])];
        const d = ay * 2 < ax ? 1 : ax * 2 < ay ? w2 : gx[i] * gy[i] > 0 ? w2 + 1 : w2 - 1;
        if (m <= mag[i + d] || m < mag[i - d]) continue;
        const deg = Math.round(Math.atan2(gy[i], gx[i]) / RAD);
        [pts.xs[pts.n], pts.ys[pts.n], pts.th[pts.n++]] = [x, y, (deg + TURN) % TURN];
      }
    pos += rows;
    if (pos < h2) return;
    if (pts.n > MAX_POINTS) {
      for (let k = 0; k < MAX_POINTS; k++) {
        const j = Math.floor((k * pts.n) / MAX_POINTS);
        [pts.xs[k], pts.ys[k], pts.th[k]] = [pts.xs[j], pts.ys[j], pts.th[j]];
      }
      [pts.weight, pts.n] = [pts.n / MAX_POINTS, MAX_POINTS];
    }
    if (pts.n < 5) return finish([]);
    acc = new Int32Array(TURN * rw);
    go(3, pts.n);
  };

  /** Every point votes for the lines through it whose direction is within SPREAD degrees of its own. */
  const stepVotes = () => {
    const count = Math.max(1, Math.floor(WORK / (2 * SPREAD + 1)));
    for (let i = pos; i < Math.min(pts.n, pos + count); i++) {
      const [x, y, t0] = [pts.xs[i], pts.ys[i], pts.th[i]];
      for (let t = t0 - SPREAD; t <= t0 + SPREAD; t++) {
        const rho = Math.round(x * COS[t + SPREAD] + y * SIN[t + SPREAD]);
        const cell = ((t + TURN) % TURN) * rw + diag + rho;
        maxVotes = Math.max(maxVotes, ++acc[cell]);
      }
    }
    pos += count;
    if (pos >= pts.n) go(4, TURN);
  };

  const votesAt = (t: number, r: number) =>
    r < -diag || r > diag ? 0 : acc[((t + TURN) % TURN) * rw + r + diag];
  /** The cells that are the most voted for within their neighbourhood, once they reach a share of the strongest and half the shortest wanted length. */
  const stepPeaks = () => {
    const count = Math.max(1, Math.floor(WORK / rw));
    const least = Math.max(1, 0.5 * minLen, 0.1 * maxVotes);
    for (let t = pos; t < upTo(count); t++)
      for (let r = -diag; r <= diag; r++) {
        const v = acc[t * rw + r + diag];
        if (v < least) continue;
        let top = true;
        for (let dt = -PEAK_THETA; dt <= PEAK_THETA && top; dt++)
          for (let dr = -PEAK_RHO; dr <= PEAK_RHO; dr++) {
            const o = votesAt(t + dt, r + dr);
            if (o > v || (o === v && (dt < 0 || (dt === 0 && dr < 0)))) {
              top = false;
              break;
            }
          }
        if (top) peaks.push({ t, r, v });
      }
    pos += count;
    if (pos < TURN) return;
    acc = new Int32Array(0);
    peaks = peaks.sort((p, q) => q.v - p.v).slice(0, CANDIDATES * maxLines);
    if (peaks.length) go(5, peaks.length);
    else finish([]);
  };

  const scratch = new Float64Array(MAX_POINTS);
  /** Each peak is made exact from the points near it, then cut into its drawn runs, in full-picture pixels. */
  const stepFits = () => {
    const count = Math.max(1, Math.floor(WORK / (3 * pts.n)));
    for (const { t, r } of peaks.slice(pos, pos + count)) {
      const first = refit(pts, { c: COS[t + SPREAD], s: SIN[t + SPREAD], rho: r, deg: t }, WIDE);
      const l = first && refit(pts, first, NEAR);
      if (!l) continue;
      for (const run of runsOf(pts, l, scratch)) {
        const len = run.b - run.a;
        const density = (run.count * pts.weight) / Math.max(len, 1);
        if (len < minLen || density < MIN_DENSITY) continue;
        const at = (u: number): [number, number] => [
          (l.rho * l.c - u * l.s + 0.5) * sx,
          (l.rho * l.s + u * l.c + 0.5) * sy,
        ];
        const [[x1, y1], [x2, y2]] = [at(run.a), at(run.b)];
        raw.push({ x1, y1, x2, y2, strength: Math.hypot(x2 - x1, y2 - y1) * density });
      }
    }
    pos += count;
    if (pos >= peaks.length) go(6, 1);
  };

  const stepTidy = () => finish(tidy(raw, maxLines, 3 * Math.max(sx, sy)));

  const stages = [stepGray, stepGradient, stepPoints, stepVotes, stepPeaks, stepFits, stepTidy];
  return {
    get done() {
      return stage >= STAGES;
    },
    get progress() {
      return stage >= STAGES ? 1 : Math.min(0.99, (stage + pos / total) / STAGES);
    },
    step: () => stages[stage]?.(),
    result: () => found,
  };
}

/** All of `edgeJob` at once, for tests and small pictures. */
export function findEdgeLines(pixels: TracePixels, opts?: EdgeOptions): EdgeLine[] {
  const job = edgeJob(pixels, opts);
  while (!job.done) job.step();
  return job.result();
}

/** What `snapToEdges` locked onto: where two lines cross (a corner) or the nearest point of one line. */
export type EdgeSnap = { pt: Pt; kind: 'corner' | 'line' };
type Near = { x: number; y: number; ux: number; uy: number; len: number; q: Pt; d: number };

/**
 * The point to lock `p` onto, in image pixels: the crossing of two lines when that is within `reach` of `p` and of both lines (each extended by half of
 * `reach` at its ends), else the nearest point of the nearest line within `reach`, else null.
 */
export function snapToEdges(p: Pt, lines: readonly EdgeLine[], reach: number): EdgeSnap | null {
  const ext = 0.5 * reach;
  const near: Near[] = [];
  for (const l of lines) {
    const len = Math.hypot(l.x2 - l.x1, l.y2 - l.y1);
    if (len === 0) continue;
    const [ux, uy] = [(l.x2 - l.x1) / len, (l.y2 - l.y1) / len];
    const t = Math.min(len + ext, Math.max(-ext, (p.x - l.x1) * ux + (p.y - l.y1) * uy));
    const q = { x: l.x1 + ux * t, y: l.y1 + uy * t };
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d <= reach) near.push({ x: l.x1, y: l.y1, ux, uy, len, q, d });
  }
  let corner: Pt | null = null;
  let best = reach;
  for (let i = 0; i < near.length; i++)
    for (let j = i + 1; j < near.length; j++) {
      const [a, b] = [near[i], near[j]];
      const cross = a.ux * b.uy - a.uy * b.ux;
      if (Math.abs(cross) < 1e-3) continue; // parallel: no crossing
      const [wx, wy] = [b.x - a.x, b.y - a.y];
      const ta = (wx * b.uy - wy * b.ux) / cross;
      const tb = (wx * a.uy - wy * a.ux) / cross;
      if (ta < -ext || ta > a.len + ext || tb < -ext || tb > b.len + ext) continue;
      const x = { x: a.x + a.ux * ta, y: a.y + a.uy * ta };
      const d = Math.hypot(p.x - x.x, p.y - x.y);
      if (d <= best) [corner, best] = [x, d];
    }
  if (corner) return { pt: corner, kind: 'corner' };
  const nearest = near.reduce<Near | null>((m, n) => (!m || n.d < m.d ? n : m), null);
  return nearest ? { pt: nearest.q, kind: 'line' } : null;
}
