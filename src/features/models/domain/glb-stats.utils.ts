import { isRecord } from '@/core/utils/guards.utils';
import type { ModelStats } from './model-finder.model';
import { list, num, obj, type Json } from './untrusted-json.utils';

/**
 * What a stored .glb costs the renderer, read from its own header: the JSON chunk plus the first bytes of every picture in the
 * binary chunk. Pure and untrusted-input safe: anything that is not a GLB, or that cannot be walked in bounded work, is `null`
 * (never a throw). No three.js, so the budget meter can read stored files without loading the renderer.
 */

const MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const TRIANGLES = 4; // glTF primitive mode for a triangle list (the default)
const MAX_VISITS = 50_000; // a node tree that fans out further than this is hostile (shared children can multiply)
const MAX_DEPTH = 64;
const MIPMAPS = 4 / 3;
const BYTES_PER_PIXEL = 4;

type Chunks = { json: Json; bin: Uint8Array | null };

function readChunks(bytes: Uint8Array): Chunks | null {
  if (bytes.byteLength < 20) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (v.getUint32(0, true) !== MAGIC || v.getUint32(4, true) !== 2) return null;
  const end = Math.min(v.getUint32(8, true), bytes.byteLength);
  let json: Json | null = null;
  let bin: Uint8Array | null = null;
  for (let at = 12; at + 8 <= end;) {
    const len = v.getUint32(at, true);
    const type = v.getUint32(at + 4, true);
    const body = at + 8;
    if (body + len > end) return null;
    if (type === CHUNK_JSON && !json) {
      const parsed: unknown = JSON.parse(
        new TextDecoder().decode(bytes.subarray(body, body + len)),
      );
      if (!isRecord(parsed)) return null;
      json = parsed;
    } else if (type === CHUNK_BIN && !bin) bin = bytes.subarray(body, body + len);
    at = body + ((len + 3) & ~3);
  }
  return json ? { json, bin } : null;
}

/** Width and height from the first bytes of a PNG, JPEG or WebP picture; null for anything else. */
export function imageSize(b: Uint8Array): [number, number] | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u16 = (p: number, le = false) => (p + 2 <= b.length ? v.getUint16(p, le) : 0);
  const u32 = (p: number) => (p + 4 <= b.length ? v.getUint32(p, true) : 0);
  const tag = (p: number) => String.fromCharCode(...b.subarray(p, p + 4));
  if (b.length > 24 && b[0] === 0x89 && tag(1) === 'PNG\r')
    return [v.getUint32(16), v.getUint32(20)];
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    for (let p = 2; p + 4 <= b.length && b[p] === 0xff;) {
      const m = b[p + 1];
      if (m === 0xff)
        p++; // fill byte
      else if ([0x01, 0xd8, ...Array.from({ length: 8 }, (_, i) => 0xd0 + i)].includes(m)) p += 2;
      else if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m))
        return [u16(p + 7), u16(p + 5)];
      else if (m === 0xda)
        return null; // image data starts: no frame header found
      else p += 2 + u16(p + 2);
    }
    return null;
  }
  if (b.length >= 30 && tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    const kind = tag(12);
    if (kind === 'VP8 ') return [u16(26, true) & 0x3fff, u16(28, true) & 0x3fff];
    if (kind === 'VP8L') {
      const bits = u32(21);
      return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
    }
    if (kind === 'VP8X')
      return [
        (b[24] | (b[25] << 8) | (b[26] << 16)) + 1,
        (b[27] | (b[28] << 8) | (b[29] << 16)) + 1,
      ];
  }
  return null;
}

/** Every texture index a material points at, in any slot or extension (`...Texture: { index }`). */
function textureIndices(material: unknown, out: Set<number>, depth = 0): void {
  if (depth > 6) return;
  for (const [k, val] of Object.entries(obj(material))) {
    if (k.endsWith('Texture') && isRecord(val)) out.add(num(val.index));
    else if (isRecord(val)) textureIndices(val, out, depth + 1);
  }
}

type Totals = { tris: number; calls: number };
type Walk = {
  all: Totals;
  near: Totals;
  far: Totals;
  hasNear: boolean;
  hasFar: boolean;
  materials: Set<number>;
};

/** Triangles and draw calls of one mesh: its mode 4 primitives, and the materials they use (-1 = the default one). */
function meshCost(json: Json, mesh: unknown, materials: Set<number>): Totals {
  const accessors = list(json.accessors);
  const count = (i: unknown) => (typeof i === 'number' ? num(obj(accessors[i]).count) : 0);
  const cost = { tris: 0, calls: 0 };
  for (const p of list(obj(mesh).primitives)) {
    const prim = obj(p);
    if (prim.mode !== undefined && prim.mode !== TRIANGLES) continue;
    const verts =
      prim.indices !== undefined ? count(prim.indices) : count(obj(prim.attributes).POSITION);
    cost.tris += Math.floor(verts / 3);
    cost.calls++;
    materials.add(typeof prim.material === 'number' ? prim.material : -1);
  }
  return cost;
}

/** Walks the scene: a mesh used by several nodes counts once per node, `near` / `far` subtrees are totalled on their own. */
function walkScene(json: Json): Walk | null {
  const nodes = list(json.nodes);
  const sceneRoots = list(obj(list(json.scenes)[num(json.scene)]).nodes);
  const childOf = new Set(nodes.flatMap((n) => list(obj(n).children)));
  const roots = sceneRoots.length
    ? sceneRoots
    : nodes.map((_, i) => i).filter((i) => !childOf.has(i));
  const w: Walk = {
    all: { tris: 0, calls: 0 },
    near: { tris: 0, calls: 0 },
    far: { tris: 0, calls: 0 },
    hasNear: false,
    hasFar: false,
    materials: new Set(),
  };
  const meshes = new Map<number, Totals & { mats: Set<number> }>();
  let visits = 0;
  const visit = (i: unknown, inNear: boolean, inFar: boolean, depth: number): boolean => {
    if (typeof i !== 'number' || !nodes[i]) return true;
    if (depth > MAX_DEPTH || ++visits > MAX_VISITS) return false;
    const node = obj(nodes[i]);
    const near = inNear || node.name === 'near';
    const far = inFar || node.name === 'far';
    w.hasNear ||= node.name === 'near';
    w.hasFar ||= node.name === 'far';
    if (typeof node.mesh === 'number') {
      let m = meshes.get(node.mesh);
      if (!m) {
        const mats = new Set<number>();
        m = { ...meshCost(json, list(json.meshes)[node.mesh], mats), mats };
        meshes.set(node.mesh, m);
      }
      for (const [on, t] of [
        [true, w.all],
        [near, w.near],
        [far, w.far],
      ] as const) {
        if (!on) continue;
        t.tris += m.tris;
        t.calls += m.calls;
      }
      m.mats.forEach((x) => w.materials.add(x));
    }
    return list(node.children).every((c) => visit(c, near, far, depth + 1));
  };
  return roots.every((r) => visit(r, false, false, 0)) ? w : null;
}

/** Distinct pictures used by `materials`, measured from the binary chunk. */
function pictures(json: Json, bin: Uint8Array | null, materials: Set<number>) {
  const textures = list(json.textures);
  const idx = new Set<number>();
  for (const m of materials) textureIndices(list(json.materials)[m], idx);
  const images = new Set<number>();
  for (const t of idx) {
    const tex = obj(textures[t]);
    const src = [tex.source, ...Object.values(obj(tex.extensions)).map((e) => obj(e).source)].find(
      (s) => typeof s === 'number',
    );
    if (typeof src === 'number') images.add(src);
  }
  const views = list(json.bufferViews);
  let [bytes, max] = [0, 0];
  for (const i of images) {
    const view = obj(views[num(obj(list(json.images)[i]).bufferView)]);
    const at = num(view.byteOffset);
    const head = bin?.subarray(at, at + Math.min(num(view.byteLength), 1 << 20)); // JPEG frame headers sit behind small EXIF blocks
    const size =
      head && obj(list(json.images)[i]).bufferView !== undefined ? imageSize(head) : null;
    if (!size || !size[0] || !size[1]) continue;
    bytes += Math.round(size[0] * size[1] * BYTES_PER_PIXEL * MIPMAPS);
    max = Math.max(max, size[0], size[1]);
  }
  return { count: images.size, bytes, max };
}

export function glbStats(input: ArrayBuffer | Uint8Array): ModelStats | null {
  try {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    const chunks = readChunks(bytes);
    const walk = chunks && walkScene(chunks.json);
    if (!chunks || !walk) return null;
    const shown = walk.hasNear ? walk.near : walk.all;
    const pics = pictures(chunks.json, chunks.bin, walk.materials);
    return {
      triangles: shown.tris,
      farTriangles: walk.hasFar ? walk.far.tris : null,
      drawCalls: shown.calls,
      materials: walk.materials.size,
      textures: pics.count,
      textureBytes: pics.bytes,
      textureMax: pics.max,
      fileBytes: bytes.byteLength,
    };
  } catch {
    return null;
  }
}
