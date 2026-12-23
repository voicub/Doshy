import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { WALL_T } from '@/features/plans/domain/geometry.utils';
import { levelIdOf, onLevel } from '@/features/plans/domain/levels.utils';
import { classify } from '@/features/plan-editor/domain/placement.utils';
import { isMounted } from '@/features/racks/domain/rack-consumers.utils';
import { isOpenAir } from '@/features/plans/domain/stairs.utils';
import type { Item, Opening, Plan, Pt, Wall } from '@/features/plans/domain/plan.model';

// Pure planning for the robot vacuum: a 5 cm occupancy grid of one storey, boustrophedon coverage of the floor the robot can reach,
// and grid A* (string-pulled) for hops between rooms and the way home. Nothing here depends on React or three.js.

/** Radius of the robot body (m). */
export const ROBOT_R = 0.17;
export const CELL = 0.05;
/** Robot centre keeps this far from every obstacle: body radius plus a cell diagonal, so a point anywhere inside a free cell is still >= ROBOT_R away. */
const CLEARANCE = ROBOT_R + 0.03;
/** Reach of the body plus side brush: floor within this of the path counts as cleaned. */
export const CLEAN_R = 0.22;
/** Distance between two lanes of the zig-zag (m): a little less than the body width so lanes overlap. */
export const LANE = 0.3;
export const LANE_ROWS = Math.round(LANE / CELL);
export const DOCK_APPROACH = CLEARANCE + 0.02;
/** Floor items raised more than this (a lamp on a desk) do not block the robot. */
const RAISED = 0.15;

export const isDockKind = (kind: string) => /(vacuum|robot)_dock/.test(kind);
export const isVacuumKind = (kind: string) => /robot_vacuum/.test(kind) && !isDockKind(kind);

export type Grid = {
  x0: number;
  y0: number;
  nx: number;
  ny: number;
  /** the robot centre may be here */
  free: Uint8Array;
  /** inside an indoor room, or in a doorway between two */
  walk: Uint8Array;
  /** inside an obstacle itself (a wall, a piece of furniture) */
  raw: Uint8Array;
  /** in or next to a doorway: crossed, never cleaned lane by lane */
  door: Uint8Array;
};

type Obb = { cx: number; cy: number; ux: number; uy: number; hw: number; hh: number };

const obbDist = (o: Obb, x: number, y: number) => {
  const dx = x - o.cx;
  const dy = y - o.cy;
  return Math.hypot(
    Math.max(Math.abs(dx * o.ux + dy * o.uy) - o.hw, 0),
    Math.max(Math.abs(dy * o.ux - dx * o.uy) - o.hh, 0),
  );
};

const rect = (cx: number, cy: number, rotDeg: number, w: number, d: number): Obb => {
  const r = (rotDeg * Math.PI) / 180;
  return { cx, cy, ux: Math.cos(r), uy: Math.sin(r), hw: w / 2, hh: d / 2 };
};

/** The solid parts of a wall in plan: its slab, cut at every door (windows stay solid). */
function wallObbs(w: Wall, doors: Opening[]): Obb[] {
  const len = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
  if (len < 1e-6) return [];
  const t = w.thickness ?? WALL_T;
  const ux = (w.b.x - w.a.x) / len;
  const uy = (w.b.y - w.a.y) / len;
  const cuts = doors
    .map((o): [number, number] => [o.t * len - o.width / 2, o.t * len + o.width / 2])
    .sort((p, q) => p[0] - q[0]);
  const spans: [number, number][] = [];
  let lo = -t / 2;
  for (const [a, b] of cuts) {
    if (a > lo) spans.push([lo, a]);
    lo = Math.max(lo, b);
  }
  if (lo < len + t / 2) spans.push([lo, len + t / 2]);
  return spans.map(([a, b]) => ({
    cx: w.a.x + (ux * (a + b)) / 2,
    cy: w.a.y + (uy * (a + b)) / 2,
    ux,
    uy,
    hw: (b - a) / 2,
    hh: t / 2,
  }));
}

/** Calls `fn(cellIndex, distance)` for every cell whose centre lies within `reach` of the box. */
function eachNear(g: Grid, o: Obb, reach: number, fn: (c: number, d: number) => void) {
  const ex = Math.abs(o.ux) * o.hw + Math.abs(o.uy) * o.hh + reach;
  const ey = Math.abs(o.uy) * o.hw + Math.abs(o.ux) * o.hh + reach;
  const i0 = Math.max(0, Math.floor((o.cx - ex - g.x0) / CELL));
  const i1 = Math.min(g.nx - 1, Math.floor((o.cx + ex - g.x0) / CELL));
  const j0 = Math.max(0, Math.floor((o.cy - ey - g.y0) / CELL));
  const j1 = Math.min(g.ny - 1, Math.floor((o.cy + ey - g.y0) / CELL));
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const d = obbDist(o, g.x0 + (i + 0.5) * CELL, g.y0 + (j + 0.5) * CELL);
      if (d <= reach) fn(j * g.nx + i, d);
    }
}

/** Occupancy grid of one storey. `skip` leaves items out (the vacuum itself). Null when the level has no indoor room. */
export function buildGrid(
  plan: Plan,
  levelId: string,
  skip: (i: Item) => boolean = () => false,
): Grid | null {
  const lv = onLevel(plan, levelId);
  const rooms = lv.rooms.filter((r) => !isOpenAir(r));
  if (!rooms.length) return null;
  const x0 = Math.floor((Math.min(...rooms.map((r) => r.x)) - 0.3) / CELL) * CELL;
  const y0 = Math.floor((Math.min(...rooms.map((r) => r.y)) - 0.3) / CELL) * CELL;
  const nx = Math.ceil((Math.max(...rooms.map((r) => r.x + r.w)) + 0.3 - x0) / CELL) + 1;
  const ny = Math.ceil((Math.max(...rooms.map((r) => r.y + r.h)) + 0.3 - y0) / CELL) + 1;
  const n = nx * ny;
  const g: Grid = {
    x0,
    y0,
    nx,
    ny,
    free: new Uint8Array(n),
    walk: new Uint8Array(n),
    raw: new Uint8Array(n),
    door: new Uint8Array(n),
  };
  const blocked = new Uint8Array(n);

  for (const r of rooms) {
    const i0 = Math.max(0, Math.ceil((r.x - x0) / CELL - 0.5));
    const i1 = Math.min(nx - 1, Math.floor((r.x + r.w - x0) / CELL - 0.5));
    const j0 = Math.max(0, Math.ceil((r.y - y0) / CELL - 0.5));
    const j1 = Math.min(ny - 1, Math.floor((r.y + r.h - y0) / CELL - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) g.walk[j * nx + i] = 1;
  }

  const solid = (o: Obb) =>
    eachNear(g, o, CLEARANCE, (c, d) => {
      blocked[c] = 1;
      if (d <= 0) g.raw[c] = 1;
    });

  const doorsOf = new Map<string, Opening[]>();
  const wallById = new Map(lv.walls.map((w) => [w.id, w]));
  for (const o of lv.openings) {
    const w = wallById.get(o.wallId);
    if (o.type !== 'door' || !w) continue;
    doorsOf.set(o.wallId, [...(doorsOf.get(o.wallId) ?? []), o]);
    const len = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
    const t = w.thickness ?? WALL_T;
    const c = {
      cx: w.a.x + (w.b.x - w.a.x) * o.t,
      cy: w.a.y + (w.b.y - w.a.y) * o.t,
      ux: (w.b.x - w.a.x) / len,
      uy: (w.b.y - w.a.y) / len,
    };
    eachNear(g, { ...c, hw: o.width / 2, hh: t / 2 + 0.02 }, 0, (k) => (g.walk[k] = 1));
    eachNear(g, { ...c, hw: o.width / 2 + 0.1, hh: t / 2 + 0.1 }, 0, (k) => (g.door[k] = 1));
  }
  for (const w of lv.walls) for (const o of wallObbs(w, doorsOf.get(w.id) ?? [])) solid(o);

  for (const it of lv.items) {
    const def = CATALOG[it.kind];
    if (
      !def ||
      skip(it) ||
      isMounted(it) ||
      classify(def, it.kind) !== 'floor' ||
      (it.elev ?? 0) > RAISED
    )
      continue;
    solid(rect(it.x, it.y, it.rot, it.w, it.d));
  }
  for (const v of plan.voids ?? [])
    if (levelIdOf(plan, v) === levelId)
      solid(rect(v.x + v.w / 2, v.y + v.h / 2, v.rot ?? 0, v.w, v.h));

  for (let c = 0; c < n; c++) g.free[c] = g.walk[c] && !blocked[c] ? 1 : 0;
  return g;
}

export const cellPt = (g: Grid, c: number): Pt => ({
  x: g.x0 + ((c % g.nx) + 0.5) * CELL,
  y: g.y0 + (Math.floor(c / g.nx) + 0.5) * CELL,
});

/** Index of the cell under a point, or -1 outside the grid. */
export function cellOf(g: Grid, p: Pt): number {
  const i = Math.floor((p.x - g.x0) / CELL);
  const j = Math.floor((p.y - g.y0) / CELL);
  return i < 0 || j < 0 || i >= g.nx || j >= g.ny ? -1 : j * g.nx + i;
}

/** Nearest cell of `mask` (default: free cells) within `maxR` metres of the point, or -1. */
export function nearestFree(g: Grid, p: Pt, maxR = 1, mask: Uint8Array = g.free): number {
  const ci = Math.floor((p.x - g.x0) / CELL);
  const cj = Math.floor((p.y - g.y0) / CELL);
  const R = Math.ceil(maxR / CELL);
  let best = -1;
  let bd = Infinity;
  for (let dj = -R; dj <= R; dj++)
    for (let di = -R; di <= R; di++) {
      const i = ci + di;
      const j = cj + dj;
      if (i < 0 || j < 0 || i >= g.nx || j >= g.ny || !mask[j * g.nx + i]) continue;
      const d = di * di + dj * dj;
      if (d < bd) ((bd = d), (best = j * g.nx + i));
    }
  return best;
}

/** Cells connected to the free cell nearest `p` (4-neighbourhood). */
export function reachable(g: Grid, p: Pt): Uint8Array {
  const out = new Uint8Array(g.nx * g.ny);
  const s = nearestFree(g, p);
  if (s < 0) return out;
  const stack = [s];
  out[s] = 1;
  for (let c = stack.pop(); c !== undefined; c = stack.pop()) {
    const i = c % g.nx;
    const j = (c - i) / g.nx;
    for (const [di, dj] of N4) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a >= g.nx || b >= g.ny) continue;
      const k = b * g.nx + a;
      if (g.free[k] && !out[k]) ((out[k] = 1), stack.push(k));
    }
  }
  return out;
}

export const N4: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
