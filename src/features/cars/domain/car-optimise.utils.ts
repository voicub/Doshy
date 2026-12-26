import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Matrix3,
  Matrix4,
  Mesh,
  Source,
  Vector3,
  type InstancedMesh,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
// @ts-expect-error @types/three has no declaration for this module
import { MeshoptSimplifier as MeshoptModule } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { isRecord } from '@/core/utils/guards.utils';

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
} = MeshoptModule;

/** How much a change of normal and of uv counts against moving a corner when `uvAware` simplifies (position differences count 1; uv is in 0 to 1). */
const NORMAL_WEIGHT = 0.5;
const UV_WEIGHT = 1.5;

export const DEFAULT_BUDGET = { near: 60000, far: 8000, maxTexture: 2048 };
export type Progress = (fraction: number, step: string) => void;
type OptimiseReport = {
  trianglesBefore: number;
  near: number;
  far: number;
  materials: number;
  droppedParts: number;
  texturesResized: number;
};
export type OptimiseResult = { root: Group; report: OptimiseReport };

type Part = { geo: BufferGeometry; mat: Material; hint: string; box: Box3; tris: number };

const HIDDEN =
  /engine|motor|seat|interior|dashboard|steering|chassis|underbody|undercarriage|suspension|exhaust|brake[ _-]?(disc|disk|rotor|caliper)/;
const KEEP =
  /(?<!steering[ _-]?)wheel|tyre|tire|rim|lamp|light|mirror|handle|glass|window|plate|licen|body|paint|logo|badge|grill/;
const JUNK = /ground|floor|shadow|backdrop|studio|turntable|platform|\bstand\b|plane/;
const FACET = /glass|window|windshield|windscreen|lamp|light|lens/;
const TEXTURE_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'];
const isTexture = (v: unknown): v is Texture => isRecord(v) && v.isTexture === true;
const triangles = (g: BufferGeometry) => (g.getIndex()?.count ?? 0) / 3; // every geometry here is indexed (bake / mergeVertices)
const MIN_TRIS = 12;
const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const diagonal = (b: Box3) => b.min.distanceTo(b.max);
const unionBox = (parts: Part[]) => parts.reduce((b, p) => b.union(p.box), new Box3());

export const countTriangles = (o: Object3D): number => {
  let n = 0;
  o.traverse((c) => {
    const m = c as Mesh;
    if (!m.isMesh) return;
    const g = m.geometry;
    n +=
      ((g.index ? g.index.count : g.getAttribute('position').count) / 3) *
      ((c as InstancedMesh).isInstancedMesh ? (c as InstancedMesh).count : 1);
  });
  return Math.floor(n);
};

/** Triangles [start, start+count) of `src` as a compact, indexed copy with world matrix `m` baked in; only position, normal, uv. */
function bake(
  src: BufferGeometry,
  m: Matrix4,
  start: number,
  count: number,
): BufferGeometry | null {
  const pos = src.getAttribute('position');
  const nor = src.getAttribute('normal');
  const uv = src.getAttribute('uv');
  const idx = src.getIndex();
  const n = Math.floor((Math.min(idx ? idx.count : pos.count, start + count) - start) / 3) * 3;
  if (n <= 0) return null;
  const remap = new Int32Array(pos.count).fill(-1);
  const order: number[] = [];
  const index = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const v = idx ? idx.getX(start + i) : start + i;
    if (remap[v] < 0) remap[v] = order.push(v) - 1;
    index[i] = remap[v];
  }
  if (m.determinant() < 0) {
    for (let i = 0; i < n; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  }
  const normalMatrix = new Matrix3().getNormalMatrix(m);
  const [p, nn, u] = [
    new Float32Array(order.length * 3),
    new Float32Array(order.length * 3),
    new Float32Array(order.length * 2),
  ];
  const v3 = new Vector3();
  order.forEach((from, to) => {
    v3.fromBufferAttribute(pos, from)
      .applyMatrix4(m)
      .toArray(p, to * 3);
    if (nor)
      v3.fromBufferAttribute(nor, from)
        .applyMatrix3(normalMatrix)
        .normalize()
        .toArray(nn, to * 3);
    if (uv) {
      u[to * 2] = uv.getX(from);
      u[to * 2 + 1] = uv.getY(from);
    }
  });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(p, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(nn, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(u, 2)); // zeros when missing, so every part has the same attribute set
  geo.setIndex(new BufferAttribute(index, 1));
  if (!nor) geo.computeVertexNormals();
  return geo;
}

/** Visible triangle meshes with their world transforms baked in. The input scene is only read. */
function collect(scene: Object3D): Part[] {
  const parts: Part[] = [];
  const walk = (o: Object3D, parent: Matrix4) => {
    if (!o.visible) return;
    const world = parent
      .clone()
      .multiply(
        o.matrixAutoUpdate ? new Matrix4().compose(o.position, o.quaternion, o.scale) : o.matrix,
      );
    const mesh = o as Mesh;
    if (mesh.isMesh && mesh.geometry.getAttribute('position')) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const ranges = Array.isArray(mesh.material)
        ? mesh.geometry.groups.map((g) => ({
            start: g.start,
            count: g.count,
            mat: mats[g.materialIndex ?? 0],
          }))
        : [{ start: 0, count: Infinity, mat: mats[0] }];
      const inst = o as InstancedMesh;
      const matrices = inst.isInstancedMesh
        ? Array.from({ length: inst.count }, (_, i) => {
            const t = new Matrix4();
            inst.getMatrixAt(i, t);
            return world.clone().multiply(t);
          })
        : [world];
      for (const m of matrices) {
        for (const r of ranges) {
          const geo = r.mat ? bake(mesh.geometry, m, r.start, r.count) : null;
          if (!geo || !r.mat) continue;
          geo.computeBoundingBox();
          parts.push({
            geo,
            mat: r.mat,
            hint: `${mesh.name} ${r.mat.name}`.toLowerCase(),
            box: geo.boundingBox as Box3,
            tris: triangles(geo),
          });
        }
      }
    }
    for (const c of o.children) walk(c, world);
  };
  walk(scene, new Matrix4());
  return parts;
}

/** Parts that do not belong on the street: ground/shadow planes, hidden mechanics, screws, the inside of a heavy model. */
function dropHidden(parts: Part[], trianglesBefore: number): Part[] {
  const rest = parts.filter((p) => !JUNK.test(p.hint));
  if (!rest.length) return parts;
  const restBox = unionBox(rest);
  const restSize = restBox.getSize(new Vector3());
  const size = new Vector3();
  const isScenery = (p: Part) => {
    if (!JUNK.test(p.hint)) return false;
    p.box.getSize(size);
    return (
      Math.min(size.x, size.y, size.z) < 0.02 * diagonal(restBox) ||
      size.x > 1.5 * restSize.x ||
      size.y > 1.5 * restSize.y ||
      size.z > 1.5 * restSize.z
    );
  };
  const kept = parts.filter((p) => !isScenery(p));
  const whole = unionBox(kept);
  const central = new Box3().setFromCenterAndSize(
    whole.getCenter(new Vector3()),
    whole.getSize(new Vector3()).multiplyScalar(0.7),
  );
  return kept.filter((p) => {
    if (KEEP.test(p.hint)) return true;
    if (HIDDEN.test(p.hint) || diagonal(p.box) < 0.015 * diagonal(whole)) return false;
    const m = p.mat as Material & { transmission?: number };
    const glassy = (m.transmission ?? 0) > 0.1 || m.opacity < 0.9;
    return !(trianglesBefore > 150000 && !glassy && central.containsBox(p.box));
  });
}

/** Per-mesh triangle goals: every mesh keeps the same share of its own size (never below its floor) so the total lands on `budget`. */
function allocate(tris: number[], floors: number[], budget: number): number[] {
  const total = (s: number) =>
    tris.reduce((a, t, i) => a + Math.min(t, Math.max(floors[i], s * t)), 0);
  if (total(1) <= budget) return tris.slice();
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (total(mid) > budget) hi = mid;
    else lo = mid;
  }
  return tris.map((t, i) => Math.min(t, Math.max(floors[i], Math.round(lo * t))));
}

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
    const whole = Uint32Array.from(index.array as ArrayLike<number>);
    const [kept] = MeshoptSimplifier.simplifyWithAttributes(
      whole,
      positions,
      3,
      attributes,
      5,
      [NORMAL_WEIGHT, NORMAL_WEIGHT, NORMAL_WEIGHT, UV_WEIGHT, UV_WEIGHT],
      null,
      target * 3,
      1,
      ['Sparse'],
    );
    return compact(welded, Array.from(kept));
  }
  const same = MeshoptSimplifier.generatePositionRemap(positions, 3); // same[i] = first vertex at the position of vertex i
  const input = Uint32Array.from(index.array as ArrayLike<number>, (v) => same[v]);
  const [kept] = MeshoptSimplifier.simplify(input, positions, 3, target * 3, 1, ['Sparse']);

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
  return build(welded, chosen, outIndex);
}

/** A geometry of only the vertices of `kept` (indices into `g`, three per triangle), renumbered, with position, normal and uv. */
function compact(g: BufferGeometry, kept: number[]): BufferGeometry {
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
  return build(g, chosen, outIndex);
}

function build(welded: BufferGeometry, chosen: number[], outIndex: Uint32Array): BufferGeometry {
  const out = new BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const src = welded.getAttribute(name);
    if (!src) continue;
    const data = new Float32Array(chosen.length * src.itemSize);
    chosen.forEach((v, i) => {
      for (let k = 0; k < src.itemSize; k++) data[i * src.itemSize + k] = src.getComponent(v, k);
    });
    out.setAttribute(name, new Float32BufferAttribute(data, src.itemSize));
  }
  out.setIndex(new BufferAttribute(outIndex, 1));
  return out;
}

const lowerPow2 = (v: number, max: number) =>
  Math.min(max, 2 ** Math.round(Math.log2(Math.max(1, v))));

/** Biggest picture (in pixels) read back to look for translucent pixels: 4096 x 4096 is 64 MB of pixels. */
const MAX_PROBE_PIXELS = 4096 * 4096;

const dimOf = (v: unknown) => (typeof v === 'number' ? v : 0);
/** Width and height of a texture's picture, [0, 0] when it has none that can be measured. */
function pictureSize(tex: Texture): [number, number] {
  const img = isRecord(tex.image) ? tex.image : null;
  return [
    dimOf(img?.naturalWidth) || dimOf(img?.width),
    dimOf(img?.naturalHeight) || dimOf(img?.height),
  ];
}

type Shrunk = { cache: Map<Texture, Texture>; count: { n: number } };

/**
 * A copy of the texture drawn smaller when its longest side exceeds `max` (browser only; the original texture and its image stay
 * untouched), else the texture itself. With `jpeg` the result is always a clone (sharing the image) that the exporter writes as JPEG.
 */
function shrink(tex: Texture, max: number, jpeg: boolean, { cache, count }: Shrunk): Texture {
  const hit = cache.get(tex);
  if (hit) return hit;
  const img = isRecord(tex.image) ? tex.image : null;
  const [w, h] = pictureSize(tex);
  let out = tex;
  if (img && typeof document !== 'undefined' && Math.max(w, h) > max) {
    const k = max / Math.max(w, h);
    const cv = document.createElement('canvas');
    cv.width = lowerPow2(w * k, max);
    cv.height = lowerPow2(h * k, max);
    try {
      const g = cv.getContext('2d');
      if (!g) throw new Error('no canvas');
      g.imageSmoothingQuality = 'high';
      g.drawImage(tex.image as CanvasImageSource, 0, 0, cv.width, cv.height); // a non-drawable image (compressed texture) throws and is caught below
      out = tex.clone();
      out.source = new Source(cv);
      out.needsUpdate = true;
      count.n++;
    } catch {
      out = tex; // compressed or data textures cannot be drawn: keep the original
    }
  }
  if (jpeg) {
    if (out === tex) out = tex.clone(); // never tag the input scene's own texture
    out.userData.mimeType = 'image/jpeg';
  }
  cache.set(tex, out);
  return out;
}

/** True when nothing in the material reads an alpha channel from its base colour picture, so that picture can be stored without one (as JPEG). */
const drawsOpaque = (m: Record<string, unknown>) => !m.transparent && !m.alphaTest && !m.alphaMap;

const translucent = (px: Uint8ClampedArray) => {
  for (let i = 3; i < px.length; i += 4) if (px[i] < 255) return true;
  return false;
};
/** Browser only: whether any pixel of the picture is not fully opaque. A picture that cannot be read counts as having alpha. */
function hasAlpha(tex: Texture, known: Map<Texture, boolean>): boolean {
  const hit = known.get(tex);
  if (hit !== undefined) return hit;
  const [w, h] = pictureSize(tex);
  let alpha = true;
  if (typeof document !== 'undefined' && w * h > 0 && w * h <= MAX_PROBE_PIXELS) {
    try {
      const cv = document.createElement('canvas');
      [cv.width, cv.height] = [w, h];
      const g = cv.getContext('2d', { willReadFrequently: true });
      g?.drawImage(tex.image as CanvasImageSource, 0, 0);
      const px = g?.getImageData(0, 0, w, h).data;
      alpha = !px || translucent(px);
    } catch {
      alpha = true;
    }
  }
  known.set(tex, alpha);
  return alpha;
}

/**
 * Sketchfab and most exporters mark nearly every material BLEND, with a picture that is in fact fully opaque. That costs the model
 * its depth writing (it sorts and shows its own inside faces) and keeps its pictures PNG, so a blend that provably blends nothing
 * (opacity 1, no alpha map, no alpha test, a base colour picture without a single translucent pixel) is made opaque.
 */
function opaqueIfEmptyBlend(m: Record<string, unknown>, known: Map<Texture, boolean>): void {
  if (!m.transparent || m.alphaTest || m.alphaMap || m.opacity !== 1) return;
  if (isTexture(m.map) && hasAlpha(m.map, known)) return;
  m.transparent = false;
  m.depthWrite = true;
}

type Item = { mat: Material; facet: boolean; geo: BufferGeometry };
export type OptimiseOptions = Partial<typeof DEFAULT_BUDGET> & {
  /** Store the pictures of opaque materials as JPEG (much smaller than the PNG default). Pictures with alpha stay PNG. */
  jpeg?: boolean;
  /** Simplify with the uv and normal in view (`simplifyGeometry`): for models whose look is a baked picture. */
  uvAware?: boolean;
};
type Filter = (parts: Part[], trianglesBefore: number) => Part[];
type Say = (fraction: number, step: string) => Promise<void>;

/** One merged, welded geometry per material, in the order of first use. */
function mergeByMaterial(parts: Part[], modelDiag: number): Item[] {
  const byMat = new Map<Material, Part[]>();
  for (const p of parts) byMat.set(p.mat, [...(byMat.get(p.mat) ?? []), p]);
  const tolerance = Math.min(1e-3, Math.max(1e-6, 1e-4 * modelDiag));
  return [...byMat].map(([mat, ps]) => {
    const merged = ps.length === 1 ? ps[0].geo : mergeGeometries(ps.map((p) => p.geo));
    if (!merged) throw new Error("This model's parts could not be combined.");
    return {
      mat,
      facet: ps.some((p) => FACET.test(p.hint)),
      geo: mergeVertices(merged, tolerance),
    };
  });
}

/** The near geometries (to the near budget) and, simplified again, the far ones. */
async function levelsOfDetail(
  items: Item[],
  budget: typeof DEFAULT_BUDGET,
  say: Say,
  uvAware: boolean,
) {
  const trisOf = (gs: BufferGeometry[]) => gs.map(triangles);
  const simplifyAll = async (
    gs: BufferGeometry[],
    goals: number[],
    from: number,
    to: number,
    keepUv: boolean,
  ) => {
    const out: BufferGeometry[] = [];
    for (let i = 0; i < gs.length; i++) {
      out.push(await simplifyGeometry(gs[i], goals[i], keepUv));
      await say(from + ((to - from) * (i + 1)) / gs.length, 'Simplifying');
    }
    return out;
  };
  const nearTris = trisOf(items.map((i) => i.geo));
  const nearGoals = allocate(
    nearTris,
    items.map((it, i) => (it.facet ? Math.ceil(nearTris[i] / 2) : Math.min(MIN_TRIS, nearTris[i]))),
    budget.near,
  );
  const near = await simplifyAll(
    items.map((i) => i.geo),
    nearGoals,
    0.4,
    0.65,
    uvAware, // the near level keeps its picture clean, even when that stops short of the goal (a model with many uv islands cannot go lower)
  );
  const farTris = trisOf(near);
  const farGoals = allocate(
    farTris,
    farTris.map((t) => Math.min(MIN_TRIS, t)),
    budget.far,
  );
  return { near, far: await simplifyAll(near, farGoals, 0.65, 0.8, false) }; // far is seen from a distance: position only, it must reach its goal
}

/** Material copies whose pictures are shrunk to `maxTexture` (and tagged JPEG where `jpeg` allows it). */
function cloneMaterials(items: Item[], maxTexture: number, jpeg: boolean) {
  const png: Shrunk = { cache: new Map(), count: { n: 0 } };
  const jpg: Shrunk = { cache: new Map(), count: png.count };
  const alpha = new Map<Texture, boolean>();
  const materials = items.map(({ mat }) => {
    const m = mat.clone();
    if (isRecord(m)) {
      if ('vertexColors' in m) m.vertexColors = false; // colour attributes are not kept
      if (jpeg) opaqueIfEmptyBlend(m, alpha);
      const mapAsJpeg = jpeg && drawsOpaque(m);
      for (const slot of TEXTURE_SLOTS) {
        const t = m[slot];
        if (!isTexture(t)) continue;
        const asJpeg = jpeg && (slot !== 'map' || mapAsJpeg); // only the base colour picture can carry alpha the renderer reads
        m[slot] = shrink(t, maxTexture, asJpeg, asJpeg ? jpg : png);
      }
    }
    return m;
  });
  return { materials, resized: png.count.n };
}

/** The "near" and "far" groups, one mesh per material each. */
function pack(
  items: Item[],
  lods: { near: BufferGeometry[]; far: BufferGeometry[] },
  mats: Material[],
  limits: { farBudget: number; modelDiag: number },
) {
  const { farBudget, modelDiag } = limits;
  const root = new Group();
  const [near, far] = [new Group(), new Group()];
  near.name = 'near';
  far.name = 'far';
  root.add(near, far);
  items.forEach(({ mat }, i) => {
    const name = mat.name || `part_${i}`;
    const nearMesh = new Mesh(lods.near[i], mats[i]);
    nearMesh.name = name;
    near.add(nearMesh);
    lods.far[i].computeBoundingBox();
    const tiny =
      triangles(lods.far[i]) < 30 && diagonal(lods.far[i].boundingBox as Box3) < 0.04 * modelDiag;
    if (tiny) return;
    const farMesh = new Mesh(lods.far[i], mats[i]);
    farMesh.name = name;
    far.add(farMesh);
  });
  // simplification can stall on odd topology: the far LOD is the performance net, so sacrifice its smallest meshes before it grows heavy
  let farTotal = countTriangles(far);
  while (farTotal > farBudget * 1.15 && far.children.length > 1) {
    const size = (m: Object3D) => diagonal((m as Mesh).geometry.boundingBox as Box3);
    const smallest = far.children.reduce((a, b) => (size(b) < size(a) ? b : a));
    far.remove(smallest);
    farTotal = countTriangles(far);
  }
  return { root, near, far };
}

/** The shared pipeline: collect, (optionally filter), merge per material, simplify near and far, shrink pictures, pack. */
async function run(
  scene: Object3D,
  opts: OptimiseOptions,
  onProgress: Progress | undefined,
  filter: Filter | null,
): Promise<OptimiseResult> {
  const { jpeg = false, uvAware = false, ...rest } = opts;
  const budget = { ...DEFAULT_BUDGET, ...rest };
  const say: Say = async (f, step) => {
    onProgress?.(f, step);
    await tick();
  };

  await say(0, 'Reading the model');
  const all = collect(scene);
  const trianglesBefore = all.reduce((a, p) => a + p.tris, 0);

  if (filter) await say(0.15, 'Removing hidden parts');
  const parts = filter ? filter(all, trianglesBefore) : all;
  if (!parts.length) throw new Error('This model has no visible parts to show.');

  await say(0.25, 'Merging');
  const modelDiag = diagonal(unionBox(parts));
  const items = mergeByMaterial(parts, modelDiag);

  await say(0.4, 'Simplifying');
  const lods = await levelsOfDetail(items, budget, say, uvAware);

  await say(0.8, 'Resizing pictures');
  const { materials, resized } = cloneMaterials(items, budget.maxTexture, jpeg);

  await say(0.95, 'Packing');
  const { root, near, far } = pack(items, lods, materials, { farBudget: budget.far, modelDiag });
  await say(1, 'Packing');
  return {
    root,
    report: {
      trianglesBefore,
      near: countTriangles(near),
      far: countTriangles(far),
      materials: items.length,
      droppedParts: all.length - parts.length,
      texturesResized: resized,
    },
  };
}

/**
 * Any model (furniture, architecture): the car pipeline without the car heuristics, so nothing is dropped. Returns a Group with two
 * child Groups, "near" and "far", one Mesh per material each, in the source orientation and units. The input scene is not changed.
 */
export const optimiseModel = (scene: Object3D, opts: OptimiseOptions = {}, onProgress?: Progress) =>
  run(scene, opts, onProgress, null);

/**
 * `scene`: a parsed glTF scene of a car: ground planes, hidden mechanics and screws are dropped first, then `optimiseModel`'s
 * pipeline runs (PNG pictures). The input scene is not changed; unresized textures are shared with it.
 */
export const optimiseCar = (
  scene: Object3D,
  opts: Partial<typeof DEFAULT_BUDGET> = {},
  onProgress?: Progress,
) => run(scene, opts, onProgress, dropHidden);

/** Binary GLB of `root` (needs FileReader and canvas, so it only works in a browser, not in plain Node). */
export async function exportGlb(root: Object3D): Promise<ArrayBuffer> {
  const out = await new GLTFExporter().parseAsync(root, {
    binary: true,
    onlyVisible: false,
    includeCustomExtensions: false,
  });
  if (!(out instanceof ArrayBuffer)) throw new Error('The car could not be packed into a file.');
  return out;
}
