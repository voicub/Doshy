import { Matrix4, Mesh, SkinnedMesh, Vector3, type BufferGeometry, type Object3D } from 'three';
import type { ModelPart, PartPiece, PartsDetection } from './model-parts.model';
import { connectedComponents, foldComponents } from './model-parts-components.utils';

export type DetectOptions = {
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
  /** Longest stretch of work (ms) before the loop gives the event loop a turn. Default 25. */
  budgetMs?: number;
};

type Draft = Omit<ModelPart, 'id' | 'group' | 'name'> & { name: string };

/** Over this many triangles the welding grid is coarser (`PartsDetection.coarse`). */
const BIG_MODEL = 200_000;
const WELD = 1e-4;
const WELD_COARSE = 3e-4;
const MAX_PARTS = 200;
const SAME_SHAPE = 0.02;
const IDENTITY = new Matrix4();

const ONE_OBJECT = 'This model is one solid object, so there is nothing to split.';
const NOTHING = 'This model has nothing to show, so there is nothing to split.';
const ANIMATED = 'This model is animated, so it cannot be split into parts.';
const CAPPED = `This model has more than ${MAX_PARTS} loose pieces, so the smallest ones were joined to the piece nearest to them.`;

const triangleCount = (g: BufferGeometry) =>
  Math.floor((g.getIndex()?.count ?? g.getAttribute('position')?.count ?? 0) / 3);
const isContent = (o: Object3D): o is Mesh =>
  o instanceof Mesh && o.visible && triangleCount(o.geometry) > 0;

/** The meshes that draw something, in file order. */
function meshesOf(o: Object3D, out: Mesh[] = []): Mesh[] {
  if (!o.visible) return out;
  if (isContent(o)) out.push(o);
  for (const c of o.children) meshesOf(c, out);
  return out;
}

const plainName = (raw: string) =>
  raw
    .replace(/[\p{C}<>]/gu, ' ')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);

/** A sleep that gives up when the signal says so; a no-op until `budgetMs` of work has passed. */
function pacer({ signal, budgetMs = 25 }: DetectOptions) {
  let last = performance.now();
  return async () => {
    signal?.throwIfAborted();
    if (performance.now() - last < budgetMs) return;
    await new Promise<void>((r) => setTimeout(r, 0));
    signal?.throwIfAborted();
    last = performance.now();
  };
}

/** The child nodes that are the parts, found by walking down through wrapper nodes; null when the hierarchy does not split. */
function nodeParts(start: Object3D): Object3D[] | null {
  let node = start;
  for (;;) {
    if (isContent(node)) return null;
    const kids = node.children.filter((c) => c.visible && meshesOf(c).length > 0);
    if (!kids.length) return null;
    if (kids.length === 1) {
      node = kids[0];
      continue;
    }
    // bare meshes all at the origin are the materials of one object (or its primitives), not separate parts
    const plain = kids.every(
      (k) => isContent(k) && !k.children.length && k.matrix.equals(IDENTITY),
    );
    return plain ? null : kids;
  }
}

type Box = { min: Vector3; max: Vector3 };

/** Bounding box in root space of the triangles `tris` of `mesh` (all of it when null), grown into `box`. */
function growBox(box: Box, root: Matrix4, mesh: Mesh, tris: Uint32Array | null) {
  const pos = mesh.geometry.getAttribute('position');
  const index = mesh.geometry.getIndex();
  const m = new Matrix4().copy(root).multiply(mesh.matrixWorld);
  const v = new Vector3();
  const add = (i: number) => {
    v.fromBufferAttribute(pos, i).applyMatrix4(m);
    box.min.min(v);
    box.max.max(v);
  };
  if (!tris) {
    for (let i = 0; i < pos.count; i++) add(i);
    return;
  }
  for (const t of tris) for (let k = 0; k < 3; k++) add(index ? index.getX(t * 3 + k) : t * 3 + k);
}

const trianglesOf = (p: PartPiece) => p.tris?.length ?? triangleCount(p.mesh.geometry);

function draftOf(name: string, pieces: PartPiece[], rootInverse: Matrix4): Draft {
  const box: Box = {
    min: new Vector3(Infinity, Infinity, Infinity),
    max: new Vector3(-Infinity, -Infinity, -Infinity),
  };
  for (const p of pieces) growBox(box, rootInverse, p.mesh, p.tris);
  const size = box.max.clone().sub(box.min);
  return {
    name,
    triangles: pieces.reduce((n, p) => n + trianglesOf(p), 0),
    size: { x: size.x, y: size.y, z: size.z },
    min: [box.min.x, box.min.y, box.min.z],
    max: [box.max.x, box.max.y, box.max.z],
    pieces,
  };
}

/** Parts that are the same shape share a group: instances of one geometry, else the same triangle count and size within 2 percent. */
function withGroups(drafts: Draft[]): ModelPart[] {
  type Rep = { id: string; tris: number; dims: number[]; key: string | null };
  const reps: Rep[] = [];
  return drafts.map((d, i) => {
    const whole = d.pieces.length > 0 && d.pieces.every((p) => !p.tris);
    const key = whole ? d.pieces.map((p) => p.mesh.geometry.uuid).join('+') : null;
    const dims = [d.size.x, d.size.y, d.size.z].sort((a, b) => a - b);
    const tol = SAME_SHAPE * Math.max(dims[2], 1e-9);
    const found = reps.find(
      (r) =>
        (key !== null && r.key === key) ||
        (Math.abs(r.tris - d.triangles) <= SAME_SHAPE * Math.max(r.tris, d.triangles) &&
          r.dims.every((x, k) => Math.abs(x - dims[k]) <= tol)),
    );
    const group = found?.id ?? `g${reps.length + 1}`;
    if (!found) reps.push({ id: group, tris: d.triangles, dims, key });
    return { ...d, id: `p${i + 1}`, group };
  });
}

const result = (
  source: PartsDetection['source'],
  parts: ModelPart[],
  extra: Partial<PartsDetection> = {},
): PartsDetection => ({
  source,
  parts,
  triangles: parts.reduce((n, p) => n + p.triangles, 0),
  coarse: false,
  ...(parts.length < 2 && { reason: parts.length ? ONE_OBJECT : NOTHING }),
  ...extra,
});

/** Left to right, then front (+z) to back, then bottom to top: the numbers stay predictable. */
function byPosition(drafts: Draft[], diagonal: number): Draft[] {
  const step = Math.max(diagonal * 0.01, 1e-9);
  const cell = (d: Draft, axis: 0 | 2) => Math.round((d.min[axis] + d.max[axis]) / 2 / step);
  return [...drafts].sort(
    (a, b) =>
      cell(a, 0) - cell(b, 0) ||
      cell(b, 2) - cell(a, 2) ||
      a.min[1] + a.max[1] - (b.min[1] + b.max[1]),
  );
}

type Welded = { drafts: Draft[]; diagonal: number; capped: boolean };

/** Loose parts: connected components over all `meshes` together (see model-parts-components.utils.ts). */
async function looseParts(
  meshes: Mesh[],
  rootInverse: Matrix4,
  coarse: boolean,
  opts: DetectOptions,
  pace: () => Promise<void>,
): Promise<Welded> {
  const inputs = [];
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  const v = new Vector3();
  for (const mesh of meshes) {
    const pos = mesh.geometry.getAttribute('position');
    const m = new Matrix4().copy(rootInverse).multiply(mesh.matrixWorld);
    const positions = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i)
        .applyMatrix4(m)
        .toArray(positions, i * 3);
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], positions[i * 3 + k]);
        hi[k] = Math.max(hi[k], positions[i * 3 + k]);
      }
    }
    inputs.push({ positions, index: mesh.geometry.getIndex()?.array ?? null });
    await pace();
  }
  opts.onProgress?.(0.15);
  const diagonal = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const comps = await connectedComponents(
    inputs,
    Math.max(diagonal * (coarse ? WELD_COARSE : WELD), 1e-9),
    lo,
    {
      pace,
      progress: (f) => opts.onProgress?.(0.15 + f * 0.7),
    },
  );
  const total = meshes.reduce((n, m) => n + triangleCount(m.geometry), 0);
  const folded = await foldComponents(comps, total, diagonal, MAX_PARTS, pace);
  opts.onProgress?.(0.9);

  // triangle lists per part and mesh: counting sort by part number, one buffer per mesh
  const pieces: PartPiece[][] = Array.from({ length: folded.count }, () => []);
  meshes.forEach((mesh, mi) => {
    const of = comps.triOf[mi];
    const counts = new Uint32Array(folded.count + 1);
    for (const c of of) counts[folded.target[c] + 1]++;
    for (let p = 0; p < folded.count; p++) counts[p + 1] += counts[p];
    const next = counts.slice(0, folded.count);
    const buffer = new Uint32Array(of.length);
    of.forEach((c, t) => (buffer[next[folded.target[c]]++] = t));
    for (let p = 0; p < folded.count; p++) {
      if (counts[p + 1] > counts[p])
        pieces[p].push({ mesh, tris: buffer.subarray(counts[p], counts[p + 1]) });
    }
  });
  const drafts = pieces.map((list, p): Draft => {
    const b = folded.boxes.subarray(p * 6, p * 6 + 6);
    return {
      name: '',
      triangles: folded.tris[p],
      size: { x: b[3] - b[0], y: b[4] - b[1], z: b[5] - b[2] },
      min: [b[0], b[1], b[2]],
      max: [b[3], b[4], b[5]],
      pieces: list,
    };
  });
  return { drafts, diagonal, capped: folded.capped };
}

/** Names the unnamed parts after their place in the list. */
const named = (drafts: Draft[]) =>
  drafts.map((d, i) => ({ ...d, name: d.name || `Part ${i + 1}` }));

/**
 * Finds the separate objects of a parsed model (see model-parts.model.ts). Looks at the "near" group when the root has one, else at the
 * whole root. Rejects with an AbortError when `signal` aborts.
 */
export async function detectParts(
  root: Object3D,
  opts: DetectOptions = {},
): Promise<PartsDetection> {
  const pace = pacer(opts);
  root.updateMatrixWorld(true);
  const rootInverse = new Matrix4().copy(root.matrixWorld).invert();
  const start = root.getObjectByName('near') ?? root;
  const meshes = meshesOf(start);
  opts.onProgress?.(0.05);
  if (!meshes.length) return result('nodes', []);

  const kids = nodeParts(start);
  if (kids) {
    const drafts: Draft[] = [];
    for (const k of kids) {
      drafts.push(
        draftOf(
          plainName(k.name),
          meshesOf(k).map((mesh) => ({ mesh, tris: null })),
          rootInverse,
        ),
      );
      await pace();
    }
    opts.onProgress?.(1);
    return result('nodes', withGroups(named(drafts)));
  }
  if (meshes.some((m) => m instanceof SkinnedMesh))
    return result('nodes', [], { reason: ANIMATED });

  const triangles = meshes.reduce((n, m) => n + triangleCount(m.geometry), 0);
  const coarse = triangles > BIG_MODEL;
  const { drafts, diagonal, capped } = await looseParts(meshes, rootInverse, coarse, opts, pace);
  const parts = withGroups(named(byPosition(drafts, diagonal)));
  opts.onProgress?.(1);
  return result('loose', parts, { coarse, ...(capped && { reason: CAPPED }) });
}
