import { clamp01, gatherX, type ClothSide } from './cloth-pose.utils';

/**
 * A small cloth solver for model curtains (docs/curtains.md, "Real model curtains"): position based dynamics (Verlet) on a coarse grid of particles hung from the rod line,
 * with distance constraints (stretch, a soft bend and shear), gravity, air drag, a wind that pushes the cloth along its normal, a floor, the wall behind it and a few boxes.
 * The model's own vertices are carried by the grid (`cloth-bind.utils.ts`), so any mesh works.
 *
 * Space: the piece's own metres, x across (-w/2 .. w/2), y up from the base, z toward the room (the back of the piece is -d/2). Column `i` (0 left .. nx - 1) and row `j`
 * (0 top .. ny - 1) make particle `j * nx + i`. Typed arrays only and nothing allocated after `createCloth`: a step is plain loops.
 * Everything is deterministic: fixed steps, no random numbers, gusts from the clock the caller advances.
 */
export type ClothConfig = {
  /** Particles across (odd, so "both" has a middle column) and down. */
  nx: number;
  ny: number;
  /** The cloth's drawn width and height in metres. */
  w: number;
  h: number;
  /** The floor lies this far below the base of the piece (the piece's `elev`), and the wall is the plane z = wallZ. */
  elev: number;
  wallZ: number;
  side: ClothSide;
  /** Every row at or above this height is pinned to the rod (at least the top row). */
  hangY: number;
  /** Fixed steps per second (each split into `substeps`). */
  hz: number;
  substeps: number;
  iterations: number;
  /** 0..1: how much the air moves this cloth (a heavy blackout cloth is hard to lift). */
  lightness: number;
  /** Differs per curtain so two curtains do not gust in step. */
  seed: number;
};

/** An oriented box in the piece's frame (yaw only): centre, half sizes along its own axes, and the heights it spans. */
export type Collider = {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  cos: number;
  sin: number;
  y0: number;
  y1: number;
};

/** The air at the cloth this step, in the piece's frame (m/s), and how unevenly it blows across the cloth (0 steady .. 1 gusty). */
export type Air = { x: number; y: number; z: number; flutter: number };

export const GRAVITY = 9.81;
const AIR_DRAG = 1.8; // 1/s: still air slows the cloth
const AIR_PUSH = 2; // 1/s per unit of lightness: acceleration along the normal per m/s of air speed through the cloth
const RAIL = 0.1; // per substep: how firmly the rings keep a column near its place along the rod (0.4 of that at the hem); it carries a gather down the cloth quickly
const RADIUS = 0.006; // m: half the cloth's thickness for collisions
const FLOOR_GRIP = 0.4; // share of sideways speed kept in a step when a particle lies on the floor
const BEND_K = 0.2;
const SHEAR_K = 0.12;
/** Speed (m/s) under which no particle moves, held for SLEEP_S, puts the cloth to sleep. */
const SLEEP_SPEED = 0.06;
const COLUMN_SWEEPS = 4;
const SLEEP_S = 1;
const BREATH = 0.12; // m/s: the push of one idle breath

export type ClothSim = {
  cfg: ClothConfig;
  n: number;
  /** Current and previous positions (3 per particle), the flat drawn layout (`flat`), the pose the cloth hangs in at the current openness (`pose`). */
  pos: Float32Array;
  prev: Float32Array;
  flat: Float32Array;
  pose: Float32Array;
  /** Per particle normal minus the flat cloth's normal (0, 0, 1): what the lighting of the model needs. */
  nrm: Float32Array;
  invMass: Float32Array;
  pinRows: number;
  /** Constraints: the two particles, the rest length (from the pose) and the stiffness 0..1. */
  ca: Uint16Array;
  cb: Uint16Array;
  rest: Float32Array;
  stiff: Float32Array;
  /** The nearest neighbour inside the same half of the cloth, for normals. */
  left: Uint16Array;
  right: Uint16Array;
  open: number;
  asleep: boolean;
  quiet: number;
  clock: number;
  breathAt: number;
  breaths: number;
  colliders: Collider[];
  gust: Float32Array;
  /** One substep in seconds. */
  h: number;
};

const gapAfter = (cfg: ClothConfig) => (cfg.side === 'both' ? (cfg.nx - 1) / 2 : -1);

/** Makes the cloth at openness 0 (drawn flat, at rest). */
export function createCloth(cfg: ClothConfig): ClothSim {
  const { nx, ny } = cfg;
  const n = nx * ny;
  const gap = gapAfter(cfg);
  const split = (i: number, k: number) => gap >= 0 && i <= gap && i + k > gap; // a link that would cross the gap of a pair
  const list: [number, number, number][] = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const at = j * nx + i;
      if (i + 1 < nx && !split(i, 1)) list.push([at, at + 1, 1]);
      if (j + 1 < ny) list.push([at, at + nx, 1]);
      if (i + 2 < nx && !split(i, 2)) list.push([at, at + 2, BEND_K]);
      if (j + 2 < ny) list.push([at, at + 2 * nx, BEND_K]);
      if (j + 1 < ny && i + 1 < nx && !split(i, 1)) {
        list.push([at, at + nx + 1, SHEAR_K]);
        list.push([at + 1, at + nx, SHEAR_K]);
      }
    }
  const left = new Uint16Array(nx);
  const right = new Uint16Array(nx);
  for (let i = 0; i < nx; i++) {
    left[i] = split(i - 1, 1) || i === 0 ? i : i - 1;
    right[i] = split(i, 1) || i === nx - 1 ? i : i + 1;
  }
  const sim: ClothSim = {
    cfg,
    n,
    pos: new Float32Array(n * 3),
    prev: new Float32Array(n * 3),
    flat: new Float32Array(n * 3),
    pose: new Float32Array(n * 3),
    nrm: new Float32Array(n * 3),
    invMass: new Float32Array(n),
    pinRows: 1,
    ca: Uint16Array.from(list, (l) => l[0]),
    cb: Uint16Array.from(list, (l) => l[1]),
    rest: new Float32Array(list.length),
    stiff: Float32Array.from(list, (l) => l[2]),
    left,
    right,
    open: 0,
    asleep: true,
    quiet: 0,
    clock: 0,
    breathAt: breathDelay(cfg.seed, 0),
    breaths: 0,
    colliders: [],
    gust: new Float32Array(nx),
    h: 1 / (cfg.hz * cfg.substeps),
  };
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const at = (j * nx + i) * 3;
      sim.flat[at] = -cfg.w / 2 + (cfg.w * i) / (nx - 1);
      sim.flat[at + 1] = cfg.h - (cfg.h * j) / (ny - 1);
      sim.flat[at + 2] = 0;
    }
  let pinRows = 1;
  while (pinRows < ny && cfg.h - (cfg.h * pinRows) / (ny - 1) >= cfg.hangY - 1e-6) pinRows++;
  sim.pinRows = pinRows;
  for (let p = 0; p < n; p++) sim.invMass[p] = p < pinRows * nx ? 0 : 1;
  setOpen(sim, 0);
  settle(sim);
  return sim;
}

/** Seconds until the idle breath number `k`: 18 to 45, the same for the same seed. */
export function breathDelay(seed: number, k: number): number {
  const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
  return 18 + 27 * (x - Math.floor(x));
}

/**
 * Moves the rod pins to the pose at openness `open`, and the rest lengths with them (the cloth keeps its length while its width follows the pins). Wakes the cloth when
 * the pose really changed. The free particles are left where they are: the next steps pull them along, so the cloth lags and swings.
 */
export function setOpen(sim: ClothSim, open: number): void {
  const { cfg, pose } = sim;
  const { nx } = cfg;
  const o = clamp01(open);
  const moved = Math.abs(o - sim.open) > 1e-4;
  sim.open = o;
  for (let j = 0; j < cfg.ny; j++)
    for (let i = 0; i < nx; i++) {
      const at = (j * nx + i) * 3;
      pose[at] = -cfg.w / 2 + cfg.w * gatherX(i / (nx - 1), o, cfg.side);
      pose[at + 1] = sim.flat[at + 1];
      pose[at + 2] = 0;
    }
  for (let c = 0; c < sim.rest.length; c++) {
    const a = sim.ca[c] * 3;
    const b = sim.cb[c] * 3;
    sim.rest[c] = Math.hypot(
      pose[a] - pose[b],
      pose[a + 1] - pose[b + 1],
      pose[a + 2] - pose[b + 2],
    );
  }
  const pinned = sim.pinRows * nx * 3;
  for (let k = 0; k < pinned; k++) {
    sim.pos[k] = pose[k];
    sim.prev[k] = pose[k];
  }
  if (moved) wake(sim);
}

/** The cloth hanging exactly in its pose, at rest and asleep (no simulation: Eco, Light, reduced motion, a curtain out of range). */
export function settle(sim: ClothSim): void {
  sim.pos.set(sim.pose);
  sim.prev.set(sim.pose);
  sim.asleep = true;
  sim.quiet = 0;
  normals(sim);
}

export function wake(sim: ClothSim): void {
  sim.asleep = false;
  sim.quiet = 0;
}

/** Pushes the cloth near (x, y, z) in the piece's frame along `dir` (a unit vector) at `speed` m/s: a tap in Live mode. */
export function nudge(
  sim: ClothSim,
  at: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  speed: number,
  radius = 0.45,
): void {
  const { pos, prev } = sim;
  const dt = sim.h;
  for (let p = sim.pinRows * sim.cfg.nx; p < sim.n; p++) {
    const k = p * 3;
    const d = Math.hypot(pos[k] - at.x, pos[k + 1] - at.y, pos[k + 2] - at.z);
    if (d >= radius) continue;
    const f = 1 - d / radius;
    prev[k] -= dir.x * speed * f * dt;
    prev[k + 1] -= dir.y * speed * f * dt;
    prev[k + 2] -= dir.z * speed * f * dt;
  }
  wake(sim);
}

/** The gentle push of an idle breath on the whole cloth (toward the room, stronger lower down), once the clock has passed `breathAt`; true when it breathed. */
export function breathe(sim: ClothSim): boolean {
  if (sim.clock < sim.breathAt) return false;
  const { cfg, prev } = sim;
  const dt = sim.h;
  for (let p = sim.pinRows * cfg.nx; p < sim.n; p++) {
    const k = p * 3;
    const low = 1 - sim.flat[k + 1] / cfg.h;
    prev[k + 2] -= BREATH * (0.3 + 0.7 * low) * dt;
  }
  sim.breaths++;
  sim.breathAt = sim.clock + breathDelay(cfg.seed, sim.breaths);
  wake(sim);
  return true;
}

/** Per particle normals (`nrm`: the normal minus (0, 0, 1)) from the neighbours inside the same half of the cloth. */
export function normals(sim: ClothSim): void {
  const { nx, ny } = sim.cfg;
  const { pos, nrm } = sim;
  for (let j = 0; j < ny; j++) {
    const up = (j > 0 ? j - 1 : j) * nx;
    const down = (j < ny - 1 ? j + 1 : j) * nx;
    for (let i = 0; i < nx; i++) {
      const l = (j * nx + sim.left[i]) * 3;
      const r = (j * nx + sim.right[i]) * 3;
      const u = (up + i) * 3;
      const d = (down + i) * 3;
      const tx = pos[r] - pos[l];
      const ty = pos[r + 1] - pos[l + 1];
      const tz = pos[r + 2] - pos[l + 2];
      const sx = pos[d] - pos[u];
      const sy = pos[d + 1] - pos[u + 1];
      const sz = pos[d + 2] - pos[u + 2];
      // (down x right) is +z for a flat cloth
      let nxv = sy * tz - sz * ty;
      let nyv = sz * tx - sx * tz;
      let nzv = sx * ty - sy * tx;
      const len = Math.hypot(nxv, nyv, nzv) || 1;
      nxv /= len;
      nyv /= len;
      nzv /= len;
      const at = (j * nx + i) * 3;
      nrm[at] = nxv;
      nrm[at + 1] = nyv;
      nrm[at + 2] = nzv - 1;
    }
  }
}

/** `out[p] = pos[p] - flat[p]` for every particle: how far the cloth has moved from the drawn layout (what the vertices follow). */
export function displacements(sim: ClothSim, out: Float32Array): void {
  for (let k = 0; k < sim.n * 3; k++) out[k] = sim.pos[k] - sim.flat[k];
}

function collide(sim: ClothSim, floorY: number): void {
  const { pos, prev, cfg, colliders } = sim;
  const wall = cfg.wallZ + RADIUS;
  for (let p = sim.pinRows * cfg.nx; p < sim.n; p++) {
    const k = p * 3;
    if (pos[k + 1] < floorY) {
      pos[k + 1] = floorY;
      prev[k] += (pos[k] - prev[k]) * (1 - FLOOR_GRIP);
      prev[k + 2] += (pos[k + 2] - prev[k + 2]) * (1 - FLOOR_GRIP);
    }
    if (pos[k + 2] < wall) pos[k + 2] = wall;
    for (let c = 0; c < colliders.length; c++) {
      const b = colliders[c];
      const y = pos[k + 1];
      if (y < b.y0 - RADIUS || y > b.y1 + RADIUS) continue;
      const dx = pos[k] - b.cx;
      const dz = pos[k + 2] - b.cz;
      const lx = dx * b.cos + dz * b.sin;
      const lz = -dx * b.sin + dz * b.cos;
      const ex = b.hx + RADIUS - Math.abs(lx);
      const ez = b.hz + RADIUS - Math.abs(lz);
      const ey = b.y1 + RADIUS - y;
      if (ex <= 0 || ez <= 0) continue;
      if (ey < ex && ey < ez) {
        pos[k + 1] = b.y1 + RADIUS;
        continue;
      }
      const nlx = ex < ez ? lx + Math.sign(lx || 1) * ex : lx;
      const nlz = ex < ez ? lz : lz + Math.sign(lz || 1) * ez;
      pos[k] = b.cx + nlx * b.cos - nlz * b.sin;
      pos[k + 2] = b.cz + nlx * b.sin + nlz * b.cos;
    }
  }
}

function solve(sim: ClothSim): void {
  const { pos, invMass, ca, cb, rest, stiff } = sim;
  for (let c = 0; c < rest.length; c++) {
    const a = ca[c];
    const b = cb[c];
    const wsum = invMass[a] + invMass[b];
    if (wsum === 0) continue;
    const ka = a * 3;
    const kb = b * 3;
    const dx = pos[kb] - pos[ka];
    const dy = pos[kb + 1] - pos[ka + 1];
    const dz = pos[kb + 2] - pos[ka + 2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-9) continue;
    const k = ((len - rest[c]) / len) * (stiff[c] / wsum);
    const fa = k * invMass[a];
    const fb = k * invMass[b];
    pos[ka] += dx * fa;
    pos[ka + 1] += dy * fa;
    pos[ka + 2] += dz * fa;
    pos[kb] -= dx * fb;
    pos[kb + 1] -= dy * fb;
    pos[kb + 2] -= dz * fb;
  }
}

/**
 * Extra passes over the links down every column, top to bottom (the rest lengths are the pose's own): a curtain hangs from its rod, so a long column needs more passes than the
 * grid's other links to stop stretching under its own weight and the wind. Both ends of a link move, so nothing is shoved and the cloth stays calm.
 */
function columns(sim: ClothSim, sweeps: number): void {
  const { nx, ny } = sim.cfg;
  const { pos, pose, invMass } = sim;
  for (let s = 0; s < sweeps; s++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx; i++) {
        const p = j * nx + i;
        const c = p + nx;
        const wsum = invMass[p] + invMass[c];
        if (wsum === 0) continue;
        const a = p * 3;
        const b = c * 3;
        const rest = Math.hypot(
          pose[b] - pose[a],
          pose[b + 1] - pose[a + 1],
          pose[b + 2] - pose[a + 2],
        );
        const dx = pos[b] - pos[a];
        const dy = pos[b + 1] - pos[a + 1];
        const dz = pos[b + 2] - pos[a + 2];
        const len = Math.hypot(dx, dy, dz) || 1;
        const k = (len - rest) / len / wsum;
        pos[a] += dx * k * invMass[p];
        pos[a + 1] += dy * k * invMass[p];
        pos[a + 2] += dz * k * invMass[p];
        pos[b] -= dx * k * invMass[c];
        pos[b + 1] -= dy * k * invMass[c];
        pos[b + 2] -= dz * k * invMass[c];
      }
}

function integrate(sim: ClothSim, h: number, air: Air): void {
  const { cfg, pos, prev, nrm, gust } = sim;
  const { nx } = cfg;
  const damp = Math.exp(-AIR_DRAG * h);
  const push = AIR_PUSH * cfg.lightness;
  const hh = h * h;
  const blow = air.x !== 0 || air.y !== 0 || air.z !== 0;
  for (let i = 0; i < nx; i++)
    gust[i] = 1 + air.flutter * 0.4 * Math.sin(sim.clock * 2.1 + i * 0.9 + cfg.seed);
  for (let p = sim.pinRows * nx; p < sim.n; p++) {
    const k = p * 3;
    const vx = pos[k] - prev[k];
    const vy = pos[k + 1] - prev[k + 1];
    const vz = pos[k + 2] - prev[k + 2];
    prev[k] = pos[k];
    prev[k + 1] = pos[k + 1];
    prev[k + 2] = pos[k + 2];
    let ax = 0;
    let ay = -GRAVITY;
    let az = 0;
    if (blow) {
      // the air through the cloth, along its normal: n = nrm + (0, 0, 1) (the stored normals are relative to the flat one)
      const g = gust[p % nx];
      const nxv = nrm[k];
      const nyv = nrm[k + 1];
      const nzv = nrm[k + 2] + 1;
      const through =
        (air.x * g - vx / h) * nxv + (air.y * g - vy / h) * nyv + (air.z * g - vz / h) * nzv;
      ax += push * through * nxv;
      ay += push * through * nyv;
      az += push * through * nzv;
    }
    const row = (p / nx) | 0;
    const rail = RAIL * (1 - (0.6 * row) / (cfg.ny - 1));
    pos[k] += vx * damp + ax * hh + (sim.pose[k] - pos[k]) * rail;
    pos[k + 1] += vy * damp + ay * hh;
    pos[k + 2] += vz * damp + az * hh;
  }
}

/**
 * One fixed step of 1 / `cfg.hz` seconds (split into `cfg.substeps`) in the air `air`. While the cloth sleeps only the clock moves; it falls asleep after SLEEP_S of stillness.
 * Returns whether the cloth moved (the vertices need writing).
 */
export function stepCloth(sim: ClothSim, air: Air): boolean {
  const { cfg } = sim;
  const dt = 1 / cfg.hz;
  if (sim.asleep) {
    sim.clock += dt;
    return false;
  }
  const h = sim.h;
  const floorY = -cfg.elev + 0.002;
  for (let s = 0; s < cfg.substeps; s++) {
    sim.clock += h;
    integrate(sim, h, air);
    for (let it = 0; it < cfg.iterations; it++) {
      solve(sim);
      collide(sim, floorY);
    }
    columns(sim, COLUMN_SWEEPS);
    collide(sim, floorY);
    normals(sim); // the next substep pushes along these, and the vertices are lit with the last
  }
  let fastest = 0;
  for (let p = sim.pinRows * cfg.nx; p < sim.n; p++) {
    const k = p * 3;
    const d = Math.hypot(
      sim.pos[k] - sim.prev[k],
      sim.pos[k + 1] - sim.prev[k + 1],
      sim.pos[k + 2] - sim.prev[k + 2],
    );
    if (d > fastest) fastest = d;
  }
  if (fastest / h < SLEEP_SPEED) {
    sim.quiet += dt;
    if (sim.quiet >= SLEEP_S) sim.asleep = true;
  } else sim.quiet = 0;
  return true;
}
