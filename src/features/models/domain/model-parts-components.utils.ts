/**
 * Connected components of triangle meshes, on typed arrays only (no three.js types), so the same code can run in a worker. Vertices of
 * ALL the meshes are welded by quantised position (a hash grid), then triangles that share a welded vertex are joined with a union-find.
 * Triangles of different meshes that meet at the same place therefore end up in one component (a part with two materials stays one part).
 */

/** One mesh: `positions` are x,y,z triples already in the common space; `index` is null for a plain triangle list. */
export type ComponentMesh = { positions: Float32Array; index: ArrayLike<number> | null };

export type Components = {
  /** Number of components, numbered 0..count-1 in order of first appearance (mesh order, then triangle order). */
  count: number;
  /** Per mesh, the component of each triangle. */
  triOf: Int32Array[];
  /** Triangles of each component. */
  tris: Uint32Array;
  /** Bounding boxes, 6 numbers per component: minX, minY, minZ, maxX, maxY, maxZ. */
  boxes: Float64Array;
};

export type ComponentOptions = {
  /** Called now and then in the long loops; await it to let the event loop breathe. */
  pace?: () => Promise<void>;
  /** Called with 0..1 as the work advances. */
  progress?: (fraction: number) => void;
};

/** How many items a loop handles between two `pace` calls. */
const CHUNK = 8192;
const EMPTY = -1;

const triangleCount = (m: ComponentMesh) =>
  Math.floor((m.index?.length ?? m.positions.length / 3) / 3);

/**
 * Open-addressing hash from a grid cell to the first vertex seen in it. Cells are three integers; a typed table keeps millions of
 * vertices cheap (no Map entries, no strings).
 */
class CellTable {
  private readonly mask: number;
  private readonly keys: Float64Array;
  private readonly vals: Int32Array;

  constructor(expected: number) {
    let size = 16;
    while (size < expected * 2) size *= 2;
    this.mask = size - 1;
    this.keys = new Float64Array(size).fill(EMPTY);
    this.vals = new Int32Array(size);
  }

  /** The vertex stored for the cell, or `vertex` itself after storing it. */
  firstIn(x: number, y: number, z: number, span: number, vertex: number): number {
    const key = x + (y + z * span) * span;
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & this.mask;
    for (;;) {
      const k = this.keys[h];
      if (k === EMPTY) {
        this.keys[h] = key;
        this.vals[h] = vertex;
        return vertex;
      }
      if (k === key) return this.vals[h];
      h = (h + 1) & this.mask;
    }
  }
}

const find = (parent: Int32Array, v: number): number => {
  let r = v;
  while (parent[r] !== r) {
    parent[r] = parent[parent[r]];
    r = parent[r];
  }
  return r;
};

const join = (parent: Int32Array, a: number, b: number) => {
  const [ra, rb] = [find(parent, a), find(parent, b)];
  if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
};

/** Welds vertices closer than about `cell` (grid cells are offset by half a cell so a model's own minimum is not on a cell edge). */
async function weld(
  meshes: ComponentMesh[],
  cell: number,
  origin: Float64Array,
  opts: ComponentOptions,
) {
  const total = meshes.reduce((n, m) => n + m.positions.length / 3, 0);
  const parent = new Int32Array(total);
  const table = new CellTable(total);
  let span = 1;
  for (const m of meshes) {
    const p = m.positions;
    for (let i = 0; i < p.length; i += 3) {
      span = Math.max(
        span,
        (p[i] - origin[0]) / cell,
        (p[i + 1] - origin[1]) / cell,
        (p[i + 2] - origin[2]) / cell,
      );
    }
  }
  span = Math.ceil(span) + 3;
  let v = 0;
  for (const m of meshes) {
    const p = m.positions;
    for (let i = 0; i < p.length; i += 3, v++) {
      const first = table.firstIn(
        Math.floor((p[i] - origin[0]) / cell + 0.5) + 1,
        Math.floor((p[i + 1] - origin[1]) / cell + 0.5) + 1,
        Math.floor((p[i + 2] - origin[2]) / cell + 0.5) + 1,
        span,
        v,
      );
      parent[v] = first;
      if (v % CHUNK === 0) await opts.pace?.();
    }
  }
  return parent;
}

/**
 * Components of all `meshes` together. `cell` is the welding tolerance in the meshes' units; `origin` any point at or below the
 * minimum corner of every vertex (so cell numbers are never negative).
 */
export async function connectedComponents(
  meshes: ComponentMesh[],
  cell: number,
  origin: ArrayLike<number>,
  opts: ComponentOptions = {},
): Promise<Components> {
  const start = Float64Array.from([origin[0], origin[1], origin[2]]);
  const parent = await weld(meshes, cell, start, opts);
  opts.progress?.(0.5);

  // a triangle joins its three corners (every vertex already points at its welded twin)
  let offset = 0;
  let done = 0;
  for (const m of meshes) {
    const n = triangleCount(m);
    const at = (t: number, k: number) => offset + (m.index ? m.index[t * 3 + k] : t * 3 + k);
    for (let t = 0; t < n; t++) {
      const a = at(t, 0);
      join(parent, a, at(t, 1));
      join(parent, a, at(t, 2));
      if (++done % CHUNK === 0) await opts.pace?.();
    }
    offset += m.positions.length / 3;
  }
  opts.progress?.(0.8);

  // number the components and measure them
  const label = new Int32Array(parent.length).fill(EMPTY);
  const counts: number[] = [];
  const boxes: number[] = [];
  const triOf: Int32Array[] = [];
  offset = 0;
  done = 0;
  for (const m of meshes) {
    const n = triangleCount(m);
    const own = new Int32Array(n);
    const p = m.positions;
    for (let t = 0; t < n; t++) {
      const first = offset + (m.index ? m.index[t * 3] : t * 3);
      const root = find(parent, first);
      let c = label[root];
      if (c === EMPTY) {
        c = counts.length;
        label[root] = c;
        counts.push(0);
        boxes.push(Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity);
      }
      own[t] = c;
      counts[c]++;
      const b = c * 6;
      for (let k = 0; k < 3; k++) {
        const vertex = (m.index ? m.index[t * 3 + k] : t * 3 + k) * 3;
        for (let axis = 0; axis < 3; axis++) {
          const value = p[vertex + axis];
          if (value < boxes[b + axis]) boxes[b + axis] = value;
          if (value > boxes[b + 3 + axis]) boxes[b + 3 + axis] = value;
        }
      }
      if (++done % CHUNK === 0) await opts.pace?.();
    }
    triOf.push(own);
    offset += p.length / 3;
  }
  opts.progress?.(1);
  return {
    count: counts.length,
    triOf,
    tris: Uint32Array.from(counts),
    boxes: Float64Array.from(boxes),
  };
}

export type Folded = {
  /** Where each component went: the new part number, 0..count-1 (parts keep the order of their first component). */
  target: Int32Array;
  count: number;
  tris: Uint32Array;
  boxes: Float64Array;
  /** Components that were joined to a neighbour only because there were more than `maxParts` of them. */
  capped: boolean;
};

/** Distance between two boxes in `boxes` (6 numbers each); 0 when they touch or overlap. */
function gap(boxes: Float64Array, a: number, b: number): number {
  let sum = 0;
  for (let axis = 0; axis < 3; axis++) {
    const d = Math.max(
      0,
      boxes[a * 6 + axis] - boxes[b * 6 + 3 + axis],
      boxes[b * 6 + axis] - boxes[a * 6 + 3 + axis],
    );
    sum += d * d;
  }
  return sum;
}

const SLIVER_TRIS = 0.005;
const SLIVER_SIZE = 0.01;

/**
 * Stray slivers (under 0.5 percent of the triangles AND under 1 percent of the model's size) are joined to the nearest other component
 * by bounding box distance, so they do not become hundreds of parts. Whatever is left beyond `maxParts` (the biggest are kept) is joined
 * the same way. When every component is a sliver none is joined for being small.
 */
export async function foldComponents(
  c: Components,
  total: number,
  diagonal: number,
  maxParts: number,
  pace?: () => Promise<void>,
): Promise<Folded> {
  const sliver = (i: number) => {
    const b = i * 6;
    const side = Math.max(
      c.boxes[b + 3] - c.boxes[b],
      c.boxes[b + 4] - c.boxes[b + 1],
      c.boxes[b + 5] - c.boxes[b + 2],
    );
    return c.tris[i] < SLIVER_TRIS * total && side < SLIVER_SIZE * diagonal;
  };
  const all = Array.from({ length: c.count }, (_, i) => i);
  const solid = all.filter((i) => !sliver(i));
  const pool = solid.length ? solid : all;
  const keep = [...pool].sort((a, b) => c.tris[b] - c.tris[a] || a - b).slice(0, maxParts);
  const capped = pool.length > keep.length;
  keep.sort((a, b) => a - b);

  const target = new Int32Array(c.count).fill(EMPTY);
  keep.forEach((comp, part) => (target[comp] = part));
  for (let i = 0; i < c.count; i++) {
    if (target[i] !== EMPTY) continue;
    let best = 0;
    let bestGap = Infinity;
    keep.forEach((comp, part) => {
      const d = gap(c.boxes, i, comp);
      if (d < bestGap) [best, bestGap] = [part, d];
    });
    target[i] = best;
    if (i % 2048 === 0) await pace?.();
  }

  const tris = new Uint32Array(keep.length);
  const boxes = new Float64Array(keep.length * 6);
  for (let p = 0; p < keep.length; p++)
    boxes.set([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], p * 6);
  for (let i = 0; i < c.count; i++) {
    const p = target[i];
    tris[p] += c.tris[i];
    for (let axis = 0; axis < 3; axis++) {
      boxes[p * 6 + axis] = Math.min(boxes[p * 6 + axis], c.boxes[i * 6 + axis]);
      boxes[p * 6 + 3 + axis] = Math.max(boxes[p * 6 + 3 + axis], c.boxes[i * 6 + 3 + axis]);
    }
  }
  return { target, count: keep.length, tris, boxes, capped };
}
