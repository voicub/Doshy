import { clamp01, pleatsOf, spanAt, type ClothSide } from './cloth-pose.utils';
import type { ClothSim } from './cloth-sim.utils';

/**
 * Carries the vertices of an imported mesh with the cloth grid: each vertex knows its cell and where in it (bilinear weights, worked out once when the curtain first shows), and
 * moves by the grid's displacement there, so any mesh follows (no skinning data in the file). Vertices work in the piece's metres ("cloth space", `cloth-sim.utils.ts`); the
 * mesh's own transform comes in as two 3x3 matrices. The folds of a gathered curtain are added here per vertex (a fixed shape times a depth that grows as the cloth gathers),
 * because a coarse grid cannot hold a fold every 25 cm. Pure typed array maths; no three.js.
 */
export type MeshBind = {
  count: number;
  /** The first particle of the vertex's cell, and where in it (0..1 across, 0..1 down). */
  cell: Uint16Array;
  fx: Float32Array;
  fy: Float32Array;
  /** The fold at the vertex (a sine, leaned toward the room) and its slope across the cloth, both faded toward the hem. */
  shape: Float32Array;
  slope: Float32Array;
};

export type GridShape = { nx: number; ny: number; w: number; h: number; side: ClothSide };

/** Where each vertex of `pos` (3 per vertex, cloth space) is across the drawn width, 0..1. */
export function acrossOf(pos: ArrayLike<number>, w: number): Float32Array {
  const out = new Float32Array(pos.length / 3);
  for (let v = 0; v < out.length; v++) out[v] = clamp01((pos[v * 3] + w / 2) / w);
  return out;
}

/** The cell and the weights inside it for a position `at` along a run of `lo .. hi` columns (or rows). */
function locate(at: number, lo: number, hi: number): [number, number] {
  const c = Math.min(hi, Math.max(lo, at));
  const i = Math.min(hi - 1, Math.floor(c));
  return [i, c - i];
}

/** Binds the vertices of one mesh (`pos`: cloth space, 3 per vertex) to the grid. A pair of panels binds each vertex to its own half, so nothing stretches across the gap. */
export function bindVertices(pos: ArrayLike<number>, g: GridShape): MeshBind {
  const count = pos.length / 3;
  const bind: MeshBind = {
    count,
    cell: new Uint16Array(count),
    fx: new Float32Array(count),
    fy: new Float32Array(count),
    shape: new Float32Array(count),
    slope: new Float32Array(count),
  };
  const folds = pleatsOf(g.w, 1).folds;
  const mid = (g.nx - 1) / 2;
  for (let v = 0; v < count; v++) {
    const u = clamp01((pos[v * 3] + g.w / 2) / g.w);
    const t = clamp01((g.h - pos[v * 3 + 1]) / g.h);
    const col = u * (g.nx - 1);
    const [i, fx] =
      g.side === 'both'
        ? col <= mid
          ? locate(col, 0, mid)
          : locate(col, mid + 1, g.nx - 1)
        : locate(col, 0, g.nx - 1);
    const [j, fy] = locate(t * (g.ny - 1), 0, g.ny - 1);
    bind.cell[v] = j * g.nx + i;
    bind.fx[v] = fx;
    bind.fy[v] = fy;
    const phase = 2 * Math.PI * folds * u;
    const fade = 1 - 0.45 * t;
    bind.shape[v] = (Math.sin(phase) + 0.4) * fade;
    bind.slope[v] = (Math.cos(phase) * 2 * Math.PI * folds * fade) / g.w;
  }
  return bind;
}

/** A mesh's rest data and its two matrices: `fromSim` takes a displacement in cloth space to the mesh's own space, `normal` takes a change of normal there (row major 3x3). */
export type MeshRest = {
  pos: Float32Array;
  nrm: Float32Array | null;
  fromSim: ArrayLike<number>;
  normal: ArrayLike<number>;
};

/**
 * Writes the deformed vertices: `out = rest + fromSim * (grid displacement at the vertex + fold)`, and when the mesh has normals, `outNrm = normalise(rest normal + normal * (grid
 * change of normal + slope of the fold))`. `disp` is `displacements(sim)`. `pleat` is the fold depth and span at the current openness (`pleatsOf`, `spanAt`).
 */
export function writeVertices(
  b: MeshBind,
  rest: MeshRest,
  sim: ClothSim,
  disp: Float32Array,
  open: number,
  out: Float32Array,
  outNrm: Float32Array | null,
): void {
  const nx = sim.cfg.nx;
  const depth = pleatsOf(sim.cfg.w, open).depth;
  const span = spanAt(open);
  const M = rest.fromSim;
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = [
    M[0],
    M[1],
    M[2],
    M[3],
    M[4],
    M[5],
    M[6],
    M[7],
    M[8],
  ];
  const N = rest.normal;
  const [n0, n1, n2, n3, n4, n5, n6, n7, n8] = [
    N[0],
    N[1],
    N[2],
    N[3],
    N[4],
    N[5],
    N[6],
    N[7],
    N[8],
  ];
  const nrm = sim.nrm;
  const restN = rest.nrm;
  const withNormals = !!outNrm && !!restN;
  for (let v = 0; v < b.count; v++) {
    const a = b.cell[v] * 3;
    const c = a + nx * 3;
    const fx = b.fx[v];
    const fy = b.fy[v];
    const w00 = (1 - fx) * (1 - fy);
    const w10 = fx * (1 - fy);
    const w01 = (1 - fx) * fy;
    const w11 = fx * fy;
    const dx = w00 * disp[a] + w10 * disp[a + 3] + w01 * disp[c] + w11 * disp[c + 3];
    const dy = w00 * disp[a + 1] + w10 * disp[a + 4] + w01 * disp[c + 1] + w11 * disp[c + 4];
    const dz =
      w00 * disp[a + 2] +
      w10 * disp[a + 5] +
      w01 * disp[c + 2] +
      w11 * disp[c + 5] +
      depth * b.shape[v];
    const k = v * 3;
    out[k] = rest.pos[k] + m0 * dx + m1 * dy + m2 * dz;
    out[k + 1] = rest.pos[k + 1] + m3 * dx + m4 * dy + m5 * dz;
    out[k + 2] = rest.pos[k + 2] + m6 * dx + m7 * dy + m8 * dz;
    if (!withNormals) continue;
    const ex =
      w00 * nrm[a] +
      w10 * nrm[a + 3] +
      w01 * nrm[c] +
      w11 * nrm[c + 3] -
      (depth * b.slope[v]) / span;
    const ey = w00 * nrm[a + 1] + w10 * nrm[a + 4] + w01 * nrm[c + 1] + w11 * nrm[c + 4];
    const ez = w00 * nrm[a + 2] + w10 * nrm[a + 5] + w01 * nrm[c + 2] + w11 * nrm[c + 5];
    const r = restN as Float32Array;
    const px = r[k] + n0 * ex + n1 * ey + n2 * ez;
    const py = r[k + 1] + n3 * ex + n4 * ey + n5 * ez;
    const pz = r[k + 2] + n6 * ex + n7 * ey + n8 * ez;
    const len = Math.hypot(px, py, pz) || 1;
    (outNrm as Float32Array)[k] = px / len;
    (outNrm as Float32Array)[k + 1] = py / len;
    (outNrm as Float32Array)[k + 2] = pz / len;
  }
}
