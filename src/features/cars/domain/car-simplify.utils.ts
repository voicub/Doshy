import {
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  Vector3,
  type InterleavedBufferAttribute,
} from 'three';
// @ts-expect-error @types/three has no declaration for this module
import { MeshoptSimplifier as MeshoptModule } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
/** The parts of three's bundled meshoptimizer simplifier used here. */
const MeshoptSimplifier: {
  ready: Promise<void>;
  generatePositionRemap(positions: Float32Array, stride: number): Uint32Array;
  simplify(
    indices: Uint32Array,
    positions: Float32Array,
    stride: number,
    targetIndexCount: number,
    targetError: number,
    flags?: string[],
  ): [Uint32Array, number];
  simplifyWithAttributes(
    indices: Uint32Array,
    positions: Float32Array,
    stride: number,
    attributes: Float32Array,
    attributesStride: number,
    weights: number[],
    lock: Uint8Array | null,
    targetIndexCount: number,
    targetError: number,
    flags?: string[],
  ): [Uint32Array, number];
  simplifyWithUpdate(
    indices: Uint32Array,
    positions: Float32Array,
    stride: number,
    attributes: Float32Array,
    attributesStride: number,
    weights: number[],
    lock: Uint8Array | null,
    targetIndexCount: number,
    targetError: number,
    flags?: string[],
  ): [number, number];
} = MeshoptModule;

/**
 * The knobs of the simplifier. A change of normal and of uv counts against moving a corner by these weights (position differences count 1; uv is in 0 to 1);
 * `attrFlags` and `positionFlags` are meshoptimizer flags of the uv aware and the position only path; `error` is the largest error allowed (1 = none, the goal decides);
 * `update` lets every collapse put the surviving vertex where the error is smallest (and blend its normal and uv) instead of leaving it where it was.
 * `LEGACY_TUNING` is what every import and every car got before the knobs existed.
 */
export type SimplifyTuning = {
  normalWeight: number;
  uvWeight: number;
  attrFlags: string[];
  positionFlags: string[];
  error: number;
  update: boolean;
};
export const LEGACY_TUNING: SimplifyTuning = {
  normalWeight: 0.5,
  uvWeight: 1.5,
  attrFlags: ['Sparse'],
  positionFlags: ['Sparse'],
  error: 1,
  update: false,
};

/**
 * The error limit (the simplifier's, as a share of the extent of the mesh) the uv aware path uses when its tuning sets none (`error` still at the legacy 1, as the near level of an import). A tuning with its own limit keeps it: the far level of an import (0.06) is allowed to cut across seams. On a flat board a collapse along
 * the border of a uv island costs nothing in position or in uv, only the displacement of the border counts: with no limit the simplifier cuts across the corner of an island
 * to get nearer to a goal it cannot reach (10 percent of the extent on the KALLSO storage bench), and the neighbouring island is then drawn with this island's picture
 * (the pine top with grey triangles). A model that cannot go on within the limit stops short of its goal, as every uv aware model may.
 */
const UV_AWARE_ERROR = 0.01;

/** Vertex data the simplifier moved: `positions` (read through the position remap `same` when given), and in the uv aware path `attributes` (normal then uv, stride 5). */
type Moved = {
  positions: Float32Array;
  same?: Uint32Array;
  attributes?: Float32Array;
  /** The box of the input (x, y, z, then u, v): a moved vertex stays inside it, so the size of the model never grows and a uv never leaves the picture area the input used. */
  lo: number[];
  hi: number[];
};

/**
 * A new geometry with about `targetTriangles` triangles, or the (welded) input itself when it is already that small.
 * Scanned cars come with split vertices (hard edges, uv seams, pieces cut at 65 535 vertices) and meshoptimizer then stalls at
 * 60-70 % of the triangles, so the simplifier works on a position-welded index. Every surviving corner then gets back the
 * normal/uv of the original vertex at that spot that best matches its triangle, so hard edges and uv seams survive.
 * With `uvAware` (a model whose look is a baked picture, such as a product model with its own texture atlas) the simplifier sees the uv and the normal too and
 * works on the original vertices: edges that cross a uv island are collapsed last, so the picture does not smear over the simplified surface.
 */
export async function simplifyGeometry(
  g: BufferGeometry,
  targetTriangles: number,
  uvAware = false,
  tuning: SimplifyTuning = LEGACY_TUNING,
): Promise<BufferGeometry> {
  const welded = g.getIndex() ? g : mergeVertices(g);
  const index = welded.getIndex();
  if (!index) return welded; // mergeVertices always indexes; this only narrows the type
  const target = Math.max(1, Math.round(targetTriangles));
  if (target >= index.count / 3) return welded;
  await MeshoptSimplifier.ready;
  const pos = welded.getAttribute('position');
  const nor = welded.getAttribute('normal');
  const uv = welded.getAttribute('uv');
  const n = pos.count;
  const positions = new Float32Array(n * 3);
  for (let i = 0; i < n; i++)
    [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]] = [
      pos.getX(i),
      pos.getY(i),
      pos.getZ(i),
    ];
  if (uvAware && uv) {
    const attributes = new Float32Array(n * 5);
    for (let i = 0; i < n; i++)
      [attributes[i * 5], attributes[i * 5 + 1], attributes[i * 5 + 2]] = nor
        ? [nor.getX(i), nor.getY(i), nor.getZ(i)]
        : [0, 0, 0];
    for (let i = 0; i < n; i++)
      [attributes[i * 5 + 3], attributes[i * 5 + 4]] = [uv.getX(i), uv.getY(i)];
    const box = boxOf(positions, attributes); // before the simplifier moves anything
    const whole = Uint32Array.from(index.array as ArrayLike<number>);
    const error = tuning.error >= LEGACY_TUNING.error ? UV_AWARE_ERROR : tuning.error;
    const weights = [
      tuning.normalWeight,
      tuning.normalWeight,
      tuning.normalWeight,
      tuning.uvWeight,
      tuning.uvWeight,
    ];
    if (tuning.update) {
      const [count] = MeshoptSimplifier.simplifyWithUpdate(
        whole,
        positions,
        3,
        attributes,
        5,
        weights,
        null,
        target * 3,
        error,
        tuning.attrFlags,
      );
      return compact(welded, Array.from(whole.subarray(0, count)), {
        positions,
        attributes,
        ...box,
      });
    }
    const [kept] = MeshoptSimplifier.simplifyWithAttributes(
      whole,
      positions,
      3,
      attributes,
      5,
      weights,
      null,
      target * 3,
      error,
      tuning.attrFlags,
    );
    return compact(welded, Array.from(kept));
  }
  const same = MeshoptSimplifier.generatePositionRemap(positions, 3); // same[i] = first vertex at the position of vertex i
  const input = Uint32Array.from(index.array as ArrayLike<number>, (v) => same[v]);
  const box = boxOf(positions);
  let kept: Uint32Array;
  if (tuning.update) {
    kept = Uint32Array.from(input);
    const [count] = MeshoptSimplifier.simplifyWithUpdate(
      kept,
      positions,
      3,
      new Float32Array(0),
      0,
      [],
      null,
      target * 3,
      tuning.error,
      tuning.positionFlags,
    );
    kept = kept.subarray(0, count);
  } else {
    [kept] = MeshoptSimplifier.simplify(
      input,
      positions,
      3,
      target * 3,
      tuning.error,
      tuning.positionFlags,
    );
  }

  const start = new Uint32Array(n + 1); // vertices sharing a position, as a list per first vertex
  for (let i = 0; i < n; i++) start[same[i] + 1]++;
  for (let i = 0; i < n; i++) start[i + 1] += start[i];
  const fill = start.slice(0, n);
  const members = new Uint32Array(n);
  for (let i = 0; i < n; i++) members[fill[same[i]]++] = i;

  const slot = new Int32Array(n).fill(-1);
  const chosen: number[] = [];
  const outIndex = new Uint32Array(kept.length);
  const [a, b, c, fn, e1, e2] = [
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
  ];
  for (let t = 0; t < kept.length; t += 3) {
    a.fromArray(positions, kept[t] * 3);
    b.fromArray(positions, kept[t + 1] * 3);
    c.fromArray(positions, kept[t + 2] * 3);
    fn.copy(e1.subVectors(b, a)).cross(e2.subVectors(c, a)).normalize();
    let first = -1;
    for (let k = 0; k < 3; k++) {
      const w = kept[t + k];
      let best = members[start[w]];
      let bestScore = -Infinity;
      for (let m = start[w]; m < start[w + 1]; m++) {
        const v = members[m];
        let score = nor ? nor.getX(v) * fn.x + nor.getY(v) * fn.y + nor.getZ(v) * fn.z : 0;
        if (uv && first >= 0)
          score -= 2 * Math.hypot(uv.getX(v) - uv.getX(first), uv.getY(v) - uv.getY(first));
        if (score > bestScore) [best, bestScore] = [v, score];
      }
      if (k === 0) first = best;
      if (slot[best] < 0) slot[best] = chosen.push(best) - 1;
      outIndex[t + k] = slot[best];
    }
  }
  return build(welded, chosen, outIndex, tuning.update ? { positions, same, ...box } : undefined);
}

/** The corners of the box of `positions` (x, y, z triples), and of the uv in `attributes` (stride 5, uv last) when there are some. */
function boxOf(positions: Float32Array, attributes?: Float32Array) {
  const [lo, hi] = [
    [Infinity, Infinity, Infinity],
    [-Infinity, -Infinity, -Infinity],
  ];
  for (let i = 0; i < positions.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], positions[i]);
    hi[i % 3] = Math.max(hi[i % 3], positions[i]);
  }
  for (let i = 0; attributes && i < attributes.length; i += 5)
    for (let k = 0; k < 2; k++) {
      lo[3 + k] = Math.min(lo[3 + k] ?? Infinity, attributes[i + 3 + k]);
      hi[3 + k] = Math.max(hi[3 + k] ?? -Infinity, attributes[i + 3 + k]);
    }
  return { lo, hi };
}

/** A geometry of only the vertices of `kept` (indices into `g`, three per triangle), renumbered, with position, normal and uv (the simplifier's own values when it `moved` them). */
function compact(g: BufferGeometry, kept: number[], moved?: Moved): BufferGeometry {
  const slot = new Map<number, number>();
  const chosen: number[] = [];
  const outIndex = new Uint32Array(kept.length);
  kept.forEach((v, i) => {
    let s = slot.get(v);
    if (s === undefined) {
      s = chosen.push(v) - 1;
      slot.set(v, s);
    }
    outIndex[i] = s;
  });
  return build(g, chosen, outIndex, moved);
}

/** Component `k` of attribute `name` at vertex `v`: the simplifier's moved value when there is one. */
function valueOf(
  src: BufferAttribute | InterleavedBufferAttribute,
  name: string,
  [v, k]: [number, number],
  moved?: Moved,
): number {
  if (!moved) return src.getComponent(v, k);
  if (name === 'position')
    return Math.min(
      moved.hi[k],
      Math.max(moved.lo[k], moved.positions[(moved.same?.[v] ?? v) * 3 + k]),
    );
  if (moved.attributes && name === 'normal') return moved.attributes[v * 5 + k];
  if (moved.attributes && name === 'uv')
    return Math.min(moved.hi[3 + k], Math.max(moved.lo[3 + k], moved.attributes[v * 5 + 3 + k]));
  return src.getComponent(v, k);
}

function build(
  welded: BufferGeometry,
  chosen: number[],
  outIndex: Uint32Array,
  moved?: Moved,
): BufferGeometry {
  const out = new BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const src = welded.getAttribute(name);
    if (!src) continue;
    const size = src.itemSize;
    const data = new Float32Array(chosen.length * size);
    chosen.forEach((v, i) => {
      for (let k = 0; k < size; k++) data[i * size + k] = valueOf(src, name, [v, k], moved);
      const len = Math.hypot(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
      if (name === 'normal' && moved?.attributes && len > 1e-9)
        for (let k = 0; k < 3; k++) data[i * 3 + k] /= len; // blended normals are shorter than 1
    });
    out.setAttribute(name, new Float32BufferAttribute(data, size));
  }
  out.setIndex(new BufferAttribute(outIndex, 1));
  return out;
}
