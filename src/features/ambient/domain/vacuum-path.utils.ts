// Boustrophedon coverage of the floor the robot can reach and the world the vacuum drives in.
import { levelIdOf, onLevel } from '@/features/plans/domain/levels.utils';
import type { Item, Plan, Pt } from '@/features/plans/domain/plan.model';
import {
  CELL,
  CLEAN_R,
  DOCK_APPROACH,
  LANE_ROWS,
  N4,
  ROBOT_R,
  buildGrid,
  cellOf,
  cellPt,
  isDockKind,
  isVacuumKind,
  nearestFree,
  reachable,
  type Grid,
} from '@/features/ambient/domain/vacuum-grid.utils';
import {
  findPath,
  makeRoute,
  smooth,
  type Route,
} from '@/features/ambient/domain/vacuum-search.utils';

// ---------- coverage ----------

type Stripe = { j: number; i0: number; i1: number };

const DISC: [number, number][] = (() => {
  const r = Math.ceil(CLEAN_R / CELL);
  const out: [number, number][] = [];
  for (let dj = -r; dj <= r; dj++)
    for (let di = -r; di <= r; di++)
      if (Math.hypot(di, dj) * CELL <= CLEAN_R + 1e-9) out.push([di, dj]);
  return out;
})();

function stampDisc(g: Grid, mask: Uint8Array, i: number, j: number) {
  for (const [di, dj] of DISC) {
    const x = i + di;
    const y = j + dj;
    if (x >= 0 && y >= 0 && x < g.nx && y < g.ny) mask[y * g.nx + x] = 1;
  }
}

/** Floor the robot should clean: indoor, not under furniture or a wall, not a doorway, and within brush reach of a cell it can drive on. */
function needMask(g: Grid, reach: Uint8Array): Uint8Array {
  const out = new Uint8Array(g.nx * g.ny);
  for (let c = 0; c < out.length; c++) {
    if (!reach[c]) continue;
    out[c] = 1;
    const i = c % g.nx;
    const j = (c - i) / g.nx;
    const edge = N4.some(([di, dj]) => {
      const x = i + di;
      const y = j + dj;
      return x < 0 || y < 0 || x >= g.nx || y >= g.ny || !g.free[y * g.nx + x];
    });
    if (edge) stampDisc(g, out, i, j);
  }
  for (let c = 0; c < out.length; c++) if (!g.walk[c] || g.raw[c] || g.door[c]) out[c] = 0;
  return out;
}

function stampRoute(g: Grid, mask: Uint8Array, pts: Pt[]) {
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k];
    const b = pts[k + 1] ?? a;
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / CELL));
    for (let s = 0; s <= steps; s++) {
      const c = cellOf(g, {
        x: a.x + ((b.x - a.x) * s) / steps,
        y: a.y + ((b.y - a.y) * s) / steps,
      });
      if (c >= 0) stampDisc(g, mask, c % g.nx, Math.floor(c / g.nx));
    }
  }
}

/** Fraction of the cleanable floor (needMask) within brush reach of the path. */
export function coverage(g: Grid, reach: Uint8Array, pts: Pt[]): number {
  const need = needMask(g, reach);
  const done = new Uint8Array(need.length);
  stampRoute(g, done, pts);
  let n = 0;
  let d = 0;
  for (let c = 0; c < need.length; c++) if (need[c]) (n++, (d += done[c]));
  return n ? d / n : 1;
}

/** The drivable cell nearest (by squared cell distance) to (ci, cj) within brush reach, or -1; the first of equals in DISC order wins. */
function nearestDrivable(g: Grid, ok: (c: number) => unknown, ci: number, cj: number): number {
  let best = -1;
  let bd = Infinity;
  for (const [di, dj] of DISC) {
    const x = ci + di;
    const y = cj + dj;
    if (x < 0 || y < 0 || x >= g.nx || y >= g.ny || !ok(y * g.nx + x)) continue;
    const d = di * di + dj * dj;
    if (d < bd) ((bd = d), (best = y * g.nx + x));
  }
  return best;
}

/** Straight lanes every LANE metres along x, then a gap-filling lane wherever the lattice missed floor that needs cleaning. */
function planStripes(g: Grid, reach: Uint8Array, need: Uint8Array): Stripe[] {
  const covered = new Uint8Array(need.length);
  const stripes: Stripe[] = [];
  const ok = (c: number) => reach[c] && !g.door[c];

  /** Lane through (i, j) over drivable floor; with `wanted` it stops where no uncleaned floor is left within brush reach. */
  const run = (i: number, j: number, wanted?: (i: number, j: number) => boolean): Stripe => {
    let i0 = i;
    let i1 = i;
    while (i0 > 0 && ok(j * g.nx + i0 - 1) && (!wanted || wanted(i0 - 1, j))) i0--;
    while (i1 < g.nx - 1 && ok(j * g.nx + i1 + 1) && (!wanted || wanted(i1 + 1, j))) i1++;
    return { j, i0, i1 };
  };
  const dirtyNear = (i: number, j: number) =>
    DISC.some(([di, dj]) => {
      const x = i + di;
      const y = j + dj;
      return (
        x >= 0 &&
        y >= 0 &&
        x < g.nx &&
        y < g.ny &&
        need[y * g.nx + x] === 1 &&
        !covered[y * g.nx + x]
      );
    });
  const addStripe = (s: Stripe) => {
    stripes.push(s);
    for (let i = s.i0; i <= s.i1; i++) stampDisc(g, covered, i, s.j);
  };

  for (let j = LANE_ROWS >> 1; j < g.ny; j += LANE_ROWS)
    for (let i = 0; i < g.nx; i++) {
      if (!ok(j * g.nx + i)) continue;
      const s = run(i, j);
      addStripe(s);
      i = s.i1;
    }
  // fill whatever the lattice missed
  for (let c = 0; c < need.length; c++) {
    if (!need[c] || covered[c]) continue;
    const ci = c % g.nx;
    const cj = (c - ci) / g.nx;
    const best = nearestDrivable(g, ok, ci, cj);
    if (best < 0) {
      covered[c] = 1;
      continue;
    }
    addStripe(run(best % g.nx, Math.floor(best / g.nx), dirtyNear));
  }
  return stripes;
}

/** BFS over reachable floor from `cur` until an unused lane end turns up (its cell, or -1); `from` keeps the way back. `round` stamps `seen` so it needs no clearing. */
function bfsToLaneEnd(
  g: Grid,
  reach: Uint8Array,
  owner: Int32Array,
  used: Uint8Array,
  seen: Int32Array,
  from: Int32Array,
  cur: number,
  round: number,
): number {
  const queue = [cur];
  seen[cur] = round;
  from[cur] = -1;
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q];
    if (owner[c] >= 0 && !used[owner[c]]) return c;
    const i = c % g.nx;
    const j = (c - i) / g.nx;
    for (const [di, dj] of N4) {
      const x = i + di;
      const y = j + dj;
      if (x < 0 || y < 0 || x >= g.nx || y >= g.ny) continue;
      const k = y * g.nx + x;
      if (seen[k] === round || !reach[k]) continue;
      seen[k] = round;
      from[k] = c;
      queue.push(k);
    }
  }
  return -1;
}

/** Chain the lanes nearest-first over the real floor, each hop string-pulled, entering a lane at one end and leaving at the other. */
function chainStripes(g: Grid, reach: Uint8Array, stripes: Stripe[], start: Pt): Pt[] {
  const owner = new Int32Array(g.nx * g.ny).fill(-1);
  stripes.forEach((s, k) => {
    owner[s.j * g.nx + s.i0] = k;
    owner[s.j * g.nx + s.i1] = k;
  });
  const used = new Uint8Array(stripes.length);
  const seen = new Int32Array(g.nx * g.ny);
  const from = new Int32Array(g.nx * g.ny);
  let cur = nearestFree(g, start);
  const out: Pt[] = [start];
  if (cur < 0) return out;
  for (let round = 1; round <= stripes.length; round++) {
    const hit = bfsToLaneEnd(g, reach, owner, used, seen, from, cur, round);
    if (hit < 0) break;
    const hop: Pt[] = [];
    for (let c = hit; c >= 0; c = from[c]) hop.push(cellPt(g, c));
    out.push(...smooth(g, hop.reverse()).slice(1));
    const s = stripes[owner[hit]];
    used[owner[hit]] = 1;
    const hi = hit % g.nx;
    const far = s.j * g.nx + (hi === s.i0 ? s.i1 : s.i0);
    out.push(cellPt(g, far));
    cur = far;
  }
  return out;
}

/**
 * Boustrophedon coverage of everything reachable from `start`: straight lanes every LANE metres along x (a lane ends at a wall, a piece of furniture
 * or a doorway, so a room is finished lane by lane before the robot crosses its door), a gap-filling lane wherever the lattice missed floor
 * (strips along walls, thin bands), then the lanes are chained nearest-first over the real floor (BFS distance) with string-pulled hops.
 * Deterministic: the same grid and start always give the same path. Returns waypoints starting at `start`.
 */
function coveragePath(g: Grid, reach: Uint8Array, start: Pt): Pt[] {
  return chainStripes(g, reach, planStripes(g, reach, needMask(g, reach)), start);
}

// ---------- the world of one vacuum ----------

export type World = {
  grid: Grid;
  reach: Uint8Array;
  levelId: string;
  /** where the robot waits for the way to clear: in front of the dock */
  dock: Pt;
  /** the spot the robot sits on the dock (touching it) */
  park: Pt;
  /** direction from park to the dock body (the robot parks nose to the dock) */
  face: Pt;
  /** park -> dock -> every lane, once */
  clean: Route;
};

/** Everything the vacuum needs, or null when it has no indoor floor to roam. The robot starts from the nearest dock on its level, else from where it stands. */
export function buildWorld(plan: Plan, vac: Item): World | null {
  const levelId = levelIdOf(plan, vac);
  const grid = buildGrid(plan, levelId, (i) => isVacuumKind(i.kind));
  if (!grid) return null;
  const docks = onLevel(plan, levelId).items.filter((i) => isDockKind(i.kind));
  const dk = docks.sort(
    (a, b) => Math.hypot(a.x - vac.x, a.y - vac.y) - Math.hypot(b.x - vac.x, b.y - vac.y),
  )[0];
  let dock: Pt = { x: vac.x, y: vac.y };
  let park = dock;
  let face: Pt = {
    x: Math.sin((vac.rot * Math.PI) / 180),
    y: -Math.cos((vac.rot * Math.PI) / 180),
  };
  if (dk) {
    const r = (dk.rot * Math.PI) / 180;
    const front = { x: -Math.sin(r), y: Math.cos(r) };
    dock = {
      x: dk.x + front.x * (dk.d / 2 + DOCK_APPROACH),
      y: dk.y + front.y * (dk.d / 2 + DOCK_APPROACH),
    };
    park = { x: dk.x + front.x * (dk.d / 2 + ROBOT_R), y: dk.y + front.y * (dk.d / 2 + ROBOT_R) };
    face = { x: -front.x, y: -front.y };
  }
  const c = nearestFree(grid, dock, 1.5);
  if (c < 0) return null;
  const snapped = cellPt(grid, c);
  if (!dk) ((dock = snapped), (park = snapped));
  else dock = snapped;
  const reach = reachable(grid, dock);
  const lanes = coveragePath(grid, reach, dock);
  return { grid, reach, levelId, dock, park, face, clean: makeRoute([park, ...lanes]) };
}

/** Way from anywhere on the floor to the parking spot, via the spot in front of the dock. Null when the robot is walled off. */
export function pathToPark(w: World, from: Pt): Pt[] | null {
  const p = findPath(w.grid, from, w.dock);
  return p && [...p, w.park];
}
