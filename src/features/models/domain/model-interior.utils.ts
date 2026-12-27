/**
 * Finds the parts of a model that can never be seen from outside (the drawer boxes, screws and hinges inside the closed carcass of
 * an IKEA product model). Pure: typed arrays in, triangle numbers out, no three.js.
 *
 * A part here is a connected component of the triangle soup (triangles that share a welded corner). A component is removed only when
 * every ray from sample points over all its triangles, in 50 directions, hits some triangle of the model: when one ray escapes, or
 * the model is too big to check, or a component has no usable sample, it stays. Triangles of see-through materials (glass) do not
 * block a ray, so what stands behind a glass door stays. Long and heavy work is cut into slices: `tick` runs between them.
 */

export type Soup = {
  /** x, y, z of every vertex, in one space for the whole model. */
  positions: Float32Array;
  /** Three vertex numbers per triangle. */
  index: Uint32Array;
  /** 1 for a triangle of a see-through material (it hides nothing behind it), else 0. Absent: none are. */
  clear?: Uint8Array;
};

export type InteriorSplit = {
  /** Triangle numbers (0 to index.length / 3 - 1) that stay, and that can be removed. */
  kept: Uint32Array;
  removed: Uint32Array;
};

export type InteriorOptions = { tick?: () => Promise<void> };

/** A model with more triangles than this is not checked: nothing is removed (the grid and the rays would hold the page too long). */
export const MAX_INTERIOR_TRIANGLES = 400_000;
const SPREAD = 48;
/** The 26 directions of a cube's faces, edges and corners: holes in CAD models run along the axes, so a view through one is caught exactly. */
const CUBE = [-1, 0, 1]
  .flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => [x, y, z])))
  .filter((d) => d.some(Boolean));
const DIRECTIONS = SPREAD + CUBE.length;
const MAX_SAMPLE_TRIANGLES = 64;
/** The share of the model's diagonal a ray starts off the surface, and the corner weld. */
const START_OFFSET = 1e-5;
const WELD = 1e-5;
const SLICE_MS = 10;
const LATTICE = 5;
/** Barycentric points over a triangle: a lattice, never on the edges. */
const SAMPLES = Array.from({ length: (LATTICE * (LATTICE + 1)) / 2 }, (_, i) => i).map((i) => {
  let row = 0;
  let left = i;
  while (left > row) left -= ++row;
  return [(left + 0.5) / (LATTICE + 1.5), (row - left + 0.5) / (LATTICE + 1.5)] as const;
});

const defaultTick = () => new Promise<void>((r) => setTimeout(r, 0));

const DIRS = (() => {
  const out = new Float32Array(DIRECTIONS * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < SPREAD; i++) {
    const y = 1 - (2 * (i + 0.5)) / SPREAD;
    const r = Math.sqrt(1 - y * y);
    out.set([Math.cos(golden * i) * r, y, Math.sin(golden * i) * r], i * 3);
  }
  CUBE.forEach((d, i) =>
    out.set(
      d.map((c) => c / Math.hypot(...d)),
      (SPREAD + i) * 3,
    ),
  );
  return out;
})();

/** `await slice()` in a long loop: yields to the page (through `tick`) once the current slice has run for a few milliseconds. */
function slicer(tick: () => Promise<void>) {
  let from = performance.now();
  return async () => {
    if (performance.now() - from < SLICE_MS) return;
    await tick();
    from = performance.now();
  };
}

/** Connected components: the component number of every triangle (triangles that share a welded corner), and how many there are. */
function components(positions: Float32Array, index: Uint32Array, weld: number) {
  const tris = index.length / 3;
  const parent = Int32Array.from({ length: tris }, (_, i) => i);
  const find = (a: number) => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]];
    return a;
  };
  const size = 2 ** Math.ceil(Math.log2(Math.max(16, index.length * 2)));
  const table = new Int32Array(size).fill(-1); // corner hash -> first triangle seen there
  const key = (v: number) => [0, 1, 2].map((a) => Math.round(positions[v * 3 + a] / weld));
  const owner = new Int32Array(size).fill(-1);
  for (let c = 0; c < index.length; c++) {
    const k = key(index[c]);
    let h = ((k[0] * 73856093) ^ (k[1] * 19349663) ^ (k[2] * 83492791)) & (size - 1);
    const t = (c / 3) | 0;
    for (;;) {
      const at = table[h];
      if (at < 0) {
        [table[h], owner[h]] = [index[c], t];
        break;
      }
      const o = key(at);
      if (o[0] === k[0] && o[1] === k[1] && o[2] === k[2]) {
        parent[find(t)] = find(owner[h]);
        break;
      }
      h = (h + 1) & (size - 1);
    }
  }
  const id = new Int32Array(tris);
  const rename = new Map<number, number>();
  for (let t = 0; t < tris; t++) {
    const root = find(t);
    if (!rename.has(root)) rename.set(root, rename.size);
    id[t] = rename.get(root) as number;
  }
  return { id, count: rename.size };
}

type Grid = {
  min: Float32Array;
  cell: number;
  dims: Int32Array;
  start: Uint32Array;
  items: Uint32Array;
};

/** Uniform grid over the triangles that block rays: every cell lists the triangles whose box reaches it. */
function buildGrid(
  positions: Float32Array,
  index: Uint32Array,
  blocks: (t: number) => boolean,
): Grid {
  const [lo, hi] = [new Float32Array(3).fill(Infinity), new Float32Array(3).fill(-Infinity)];
  for (let i = 0; i < positions.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], positions[i]);
    hi[i % 3] = Math.max(hi[i % 3], positions[i]);
  }
  const tris = index.length / 3;
  const extent = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-9);
  const cell = extent / Math.min(96, Math.max(8, Math.round(Math.cbrt(tris) * 1.6)));
  const dims = Int32Array.from([0, 1, 2], (a) => Math.floor((hi[a] - lo[a]) / cell) + 1);
  const cells = dims[0] * dims[1] * dims[2];
  const range = (t: number) => {
    const r = new Int32Array(6);
    for (let a = 0; a < 3; a++) {
      const v = [0, 1, 2].map((k) => positions[index[t * 3 + k] * 3 + a]);
      const clampTo = (x: number) =>
        Math.min(dims[a] - 1, Math.max(0, Math.floor((x - lo[a]) / cell)));
      [r[a], r[a + 3]] = [
        clampTo(Math.min(...v) - cell * 1e-3),
        clampTo(Math.max(...v) + cell * 1e-3),
      ];
    }
    return r;
  };
  const start = new Uint32Array(cells + 1);
  const visit = (fn: (c: number, t: number) => void) => {
    for (let t = 0; t < tris; t++) {
      if (!blocks(t)) continue;
      const r = range(t);
      for (let z = r[2]; z <= r[5]; z++)
        for (let y = r[1]; y <= r[4]; y++)
          for (let x = r[0]; x <= r[3]; x++) fn(x + dims[0] * (y + dims[1] * z), t);
    }
  };
  visit((c) => start[c + 1]++);
  for (let c = 0; c < cells; c++) start[c + 1] += start[c];
  const fill = start.slice(0, cells);
  const items = new Uint32Array(start[cells]);
  visit((c, t) => (items[fill[c]++] = t));
  return { min: lo, cell, dims, start, items };
}

/** Whether the ray (o, d) meets any triangle of the grid except `skip`: Amanatides and Woo's walk over the cells, Moller and Trumbore's test. */
function blocked(
  g: Grid,
  positions: Float32Array,
  index: Uint32Array,
  o: Float32Array,
  d: Float32Array,
  skip: number,
) {
  const cur = new Int32Array(3);
  const step = new Int32Array(3);
  const tMax = new Float64Array(3);
  const tDelta = new Float64Array(3);
  for (let a = 0; a < 3; a++) {
    cur[a] = Math.min(g.dims[a] - 1, Math.max(0, Math.floor((o[a] - g.min[a]) / g.cell)));
    step[a] = d[a] >= 0 ? 1 : -1;
    const edge = g.min[a] + (cur[a] + (d[a] >= 0 ? 1 : 0)) * g.cell;
    tMax[a] = d[a] === 0 ? Infinity : (edge - o[a]) / d[a];
    tDelta[a] = d[a] === 0 ? Infinity : g.cell / Math.abs(d[a]);
  }
  for (;;) {
    const c = cur[0] + g.dims[0] * (cur[1] + g.dims[1] * cur[2]);
    for (let i = g.start[c]; i < g.start[c + 1]; i++) {
      const t = g.items[i];
      if (t !== skip && hits(positions, index, t, o, d)) return true;
    }
    const a = tMax[0] < tMax[1] ? (tMax[0] < tMax[2] ? 0 : 2) : tMax[1] < tMax[2] ? 1 : 2;
    cur[a] += step[a];
    if (cur[a] < 0 || cur[a] >= g.dims[a]) return false;
    tMax[a] += tDelta[a];
  }
}

function hits(p: Float32Array, index: Uint32Array, t: number, o: Float32Array, d: Float32Array) {
  const [a, b, c] = [index[t * 3] * 3, index[t * 3 + 1] * 3, index[t * 3 + 2] * 3];
  const e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
  const e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
  const px = d[1] * e2[2] - d[2] * e2[1];
  const py = d[2] * e2[0] - d[0] * e2[2];
  const pz = d[0] * e2[1] - d[1] * e2[0];
  const det = e1[0] * px + e1[1] * py + e1[2] * pz;
  if (Math.abs(det) < 1e-18) return false;
  const [tx, ty, tz] = [o[0] - p[a], o[1] - p[a + 1], o[2] - p[a + 2]];
  const u = (tx * px + ty * py + tz * pz) / det;
  if (u < 0 || u > 1) return false;
  const qx = ty * e1[2] - tz * e1[1];
  const qy = tz * e1[0] - tx * e1[2];
  const qz = tx * e1[1] - ty * e1[0];
  const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
  if (v < 0 || u + v > 1) return false;
  return (e2[0] * qx + e2[1] * qy + e2[2] * qz) / det > 0;
}

/** Whether any ray from the points of triangle `t` (the unit normal first, both ways) leaves the model without meeting a triangle. */
function seesOutside(
  g: Grid,
  p: Float32Array,
  index: Uint32Array,
  t: number,
  offset: number,
): boolean {
  const [a, b, c] = [index[t * 3] * 3, index[t * 3 + 1] * 3, index[t * 3 + 2] * 3];
  const e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
  const e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
  const n = [
    e1[1] * e2[2] - e1[2] * e2[1],
    e1[2] * e2[0] - e1[0] * e2[2],
    e1[0] * e2[1] - e1[1] * e2[0],
  ];
  const len = Math.hypot(n[0], n[1], n[2]);
  if (!(len > 1e-18)) return true; // a flat sliver has no side to look from: stays
  const dirs = [
    [n[0] / len, n[1] / len, n[2] / len],
    [-n[0] / len, -n[1] / len, -n[2] / len],
  ];
  const o = new Float32Array(3);
  const d = new Float32Array(3);
  for (const [u, v] of SAMPLES) {
    for (let i = -dirs.length; i < DIRECTIONS; i++) {
      const dir = i < 0 ? dirs[i + dirs.length] : [DIRS[i * 3], DIRS[i * 3 + 1], DIRS[i * 3 + 2]];
      for (let k = 0; k < 3; k++) {
        d[k] = dir[k];
        o[k] = p[a + k] + e1[k] * u + e2[k] * v + dir[k] * offset;
      }
      if (!blocked(g, p, index, o, d, t)) return true;
    }
  }
  return false;
}

/**
 * Which triangles of the soup stay and which can be removed because nothing of them can be seen from outside. Never removes a triangle
 * of a component that any sampled ray can leave by.
 */
export async function splitInterior(
  soup: Soup,
  options: InteriorOptions = {},
): Promise<InteriorSplit> {
  const { positions, index, clear } = soup;
  const tris = index.length / 3;
  const all = Uint32Array.from({ length: tris }, (_, t) => t);
  if (tris === 0 || tris > MAX_INTERIOR_TRIANGLES)
    return { kept: all, removed: new Uint32Array(0) };
  const slice = slicer(options.tick ?? defaultTick);
  await slice();
  const diagonal = Math.hypot(
    ...[0, 1, 2].map((a) => {
      let [lo, hi] = [Infinity, -Infinity];
      for (let i = a; i < positions.length; i += 3)
        [lo, hi] = [Math.min(lo, positions[i]), Math.max(hi, positions[i])];
      return hi - lo;
    }),
  );
  const { id, count } = components(positions, index, Math.max(diagonal * WELD, 1e-9));
  await slice();
  const grid = buildGrid(positions, index, (t) => !clear?.[t]);
  const members: number[][] = Array.from({ length: count }, () => []);
  for (let t = 0; t < tris; t++) members[id[t]].push(t);
  const hidden = new Uint8Array(tris);
  for (const comp of members) {
    await slice();
    const stride = Math.max(1, Math.floor(comp.length / MAX_SAMPLE_TRIANGLES));
    let visible = false;
    for (let i = 0; i < comp.length && !visible; i += stride)
      visible = seesOutside(grid, positions, index, comp[i], diagonal * START_OFFSET);
    if (!visible) for (const t of comp) hidden[t] = 1;
  }
  const kept = all.filter((t) => !hidden[t]);
  return { kept, removed: all.filter((t) => hidden[t]) };
}

/** The share (0 to 1) of the triangles that `splitInterior` would remove. */
export async function hiddenFraction(soup: Soup, options: InteriorOptions = {}): Promise<number> {
  const { removed } = await splitInterior(soup, options);
  return soup.index.length ? removed.length / (soup.index.length / 3) : 0;
}
