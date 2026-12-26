import { inflateRawSync } from 'node:zlib';
import { isRecord } from '@/core/utils/guards.utils';
import { ModelError, bad } from './model-library.errors';
import type { ImportReport } from './model-library.model';
import { MAX_ENTRIES, MAX_UNZIPPED } from './sketchfab.constants';
import { list, num, obj, type Json } from './untrusted-json.utils';

// Reading a model archive and a .glb file. Pure: bytes in, bytes or a refusal (`ModelError`) out; nothing here touches the network or the disk.

/** The sentence for a model that needs a decoder this app does not have: it names the compression and says how to get a readable file. */
const compressedWith = (extension: string): string => {
  const name = /draco/i.test(extension)
    ? 'Draco mesh compression'
    : /meshopt/i.test(extension)
      ? 'meshopt compression'
      : 'KTX2 texture compression';
  return `This model uses ${name}, which this app cannot read. Export it again without compression (in Blender, untick Compression in the glTF export) and try again.`;
};

export function readZip(
  buf: Uint8Array,
  limits: { maxTotal: number; maxEntries: number } = {
    maxTotal: MAX_UNZIPPED,
    maxEntries: MAX_ENTRIES,
  },
): Map<string, Uint8Array> {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  const zipBad = () => bad('The model archive is damaged.');
  if (end < 0) throw zipBad();
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  if (count === 0xffff || p === 0xffffffff) throw zipBad();
  if (count > limits.maxEntries)
    throw new ModelError('too_big', 'This model has too many files to open safely.');
  const out = new Map<string, Uint8Array>();
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || v.getUint32(p, true) !== 0x02014b50) throw zipBad();
    const flags = v.getUint16(p + 8, true);
    const method = v.getUint16(p + 10, true);
    const csize = v.getUint32(p + 20, true);
    const usize = v.getUint32(p + 24, true);
    const nameLen = v.getUint16(p + 28, true);
    const local = v.getUint32(p + 42, true);
    const name = new TextDecoder()
      .decode(buf.subarray(p + 46, p + 46 + nameLen))
      .replaceAll('\\', '/');
    p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (name.endsWith('/')) continue;
    if (flags & 1) throw bad('This model archive is password protected.');
    total += usize;
    if (total > limits.maxTotal)
      throw new ModelError('too_big', 'This model is too big to open safely.');
    if (local + 30 > buf.length || v.getUint32(local, true) !== 0x04034b50) throw zipBad();
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    if (start + csize > buf.length) throw zipBad();
    const raw = buf.subarray(start, start + csize);
    let data: Uint8Array;
    if (method === 0) {
      if (csize !== usize) throw zipBad();
      data = raw;
    } else if (method === 8) {
      try {
        data = usize === 0 ? new Uint8Array(0) : inflateRawSync(raw, { maxOutputLength: usize });
      } catch {
        throw zipBad();
      }
      if (data.length !== usize) throw zipBad();
    } else throw zipBad();
    out.set(name, data);
  }
  return out;
}

const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const pad4 = (n: number) => (n + 3) & ~3;

function packGlb(json: unknown, bin: Uint8Array | null) {
  const j = new TextEncoder().encode(JSON.stringify(json));
  const jLen = pad4(j.length);
  const bLen = bin ? pad4(bin.length) : 0;
  const total = 12 + 8 + jLen + (bin ? 8 + bLen : 0);
  const out = new Uint8Array(total).fill(0);
  const v = new DataView(out.buffer);
  v.setUint32(0, 0x46546c67, true);
  v.setUint32(4, 2, true);
  v.setUint32(8, total, true);
  v.setUint32(12, jLen, true);
  v.setUint32(16, CHUNK_JSON, true);
  out.set(j, 20);
  out.fill(0x20, 20 + j.length, 20 + jLen);
  if (bin) {
    v.setUint32(20 + jLen, bLen, true);
    v.setUint32(24 + jLen, CHUNK_BIN, true);
    out.set(bin, 28 + jLen);
  }
  return out;
}

/** A JSON object from UTF-8 bytes; anything else (not UTF-8, not JSON, not an object) is a refused model. */
function jsonObject(bytes: Uint8Array | undefined): Json {
  try {
    const v: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (isRecord(v)) return v;
  } catch {
    // refused below, like a value that parsed but is not an object
  }
  throw bad();
}

function parseGlb(buf: Uint8Array): { json: Json; bin: Uint8Array | null } {
  if (buf.length < 20) throw bad();
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (v.getUint32(0, true) !== 0x46546c67) throw bad('This file is not a GLB 3D model.');
  if (v.getUint32(4, true) !== 2) throw bad('This model uses an unsupported glTF version.');
  if (v.getUint32(8, true) !== buf.length) throw bad('This model file is incomplete.');
  const jLen = v.getUint32(12, true);
  if (v.getUint32(16, true) !== CHUNK_JSON || 20 + jLen > buf.length) throw bad();
  const json = jsonObject(buf.subarray(20, 20 + jLen));
  let bin: Uint8Array | null = null;
  const at = 20 + jLen;
  if (at + 8 <= buf.length && v.getUint32(at + 4, true) === CHUNK_BIN) {
    const bLen = v.getUint32(at, true);
    if (at + 8 + bLen > buf.length) throw bad();
    bin = buf.subarray(at + 8, at + 8 + bLen);
  }
  return { json, bin };
}

const OK_REQUIRED: Record<string, true> = {
  KHR_texture_transform: true,
  KHR_mesh_quantization: true,
  EXT_texture_webp: true,
};

/** A GLB whose JSON has at least one mesh (checked by `validateGlb`), with its binary chunk. */
type ValidGlb = { json: Json & { meshes: unknown[] }; bin: Uint8Array | null };

export function validateGlb(buf: Uint8Array): ValidGlb {
  const { json, bin } = parseGlb(buf);
  for (const e of list(json.extensionsRequired)) {
    if (/draco|meshopt|basisu|ktx2/i.test(String(e))) throw bad(compressedWith(String(e)));
    if (
      typeof e !== 'string' ||
      (!Object.hasOwn(OK_REQUIRED, e) && !e.startsWith('KHR_materials_'))
    )
      throw bad('This model needs a feature this app cannot read yet; try another one');
  }
  const buffers = list(json.buffers);
  if (
    buffers.some((b) => obj(b).uri !== undefined) ||
    list(json.images).some((i) => obj(i).uri !== undefined)
  )
    throw bad('This model points to files outside itself.');
  const meshes = list(json.meshes);
  if (!meshes.length) throw bad('This file has no 3D shape in it.');
  const have = bin?.length ?? 0;
  if (num(obj(buffers[0]).byteLength) > have) throw bad('This model file is incomplete.');
  for (const bv of list(json.bufferViews))
    if (num(obj(bv).byteOffset) + num(obj(bv).byteLength) > have)
      throw bad('This model file is incomplete.');
  return { json: { ...json, meshes }, bin };
}

function dropExtras(v: unknown) {
  if (Array.isArray(v)) v.forEach(dropExtras);
  else if (isRecord(v)) {
    delete v.extras;
    Object.values(v).forEach(dropExtras);
  }
}

/** Removes cameras, lights, animations and extras; skins and names stay. */
export function stripGlb(buf: Uint8Array) {
  const { json, bin } = parseGlb(buf);
  delete json.cameras;
  delete json.animations;
  const LIGHTS = 'KHR_lights_punctual';
  const dropLights = (o: Json) => {
    if (!isRecord(o.extensions)) return;
    delete o.extensions[LIGHTS];
    if (!Object.keys(o.extensions).length) delete o.extensions;
  };
  for (const n of list(json.nodes)) {
    const node = obj(n);
    delete node.camera;
    dropLights(node);
  }
  dropLights(json);
  for (const k of ['extensionsUsed', 'extensionsRequired']) {
    const used = json[k];
    if (!Array.isArray(used)) continue;
    const kept = used.filter((e) => e !== LIGHTS);
    if (kept.length) json[k] = kept;
    else delete json[k];
  }
  dropExtras(json);
  return packGlb(json, bin);
}

const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

/** One .gltf + .bin + pictures from a zip -> one binary GLB. Refuses links that point outside the zip. */
export function gltfZipToGlb(files: Map<string, Uint8Array>): Uint8Array {
  const path = [...files.keys()]
    .filter((k) => /\.gltf$/i.test(k) && !k.startsWith('__MACOSX'))
    .sort((a, b) => a.split('/').length - b.split('/').length)[0];
  if (!path) throw bad('No model was found inside the download.');
  const base = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
  const json = jsonObject(files.get(path));
  const resolve = (uri: unknown): { data: Uint8Array; ext: string } => {
    if (typeof uri !== 'string') throw bad();
    const m = /^data:([^;,]*)(;base64)?,/.exec(uri);
    if (m) {
      const body = uri.slice(m[0].length);
      return {
        data: m[2] ? Buffer.from(body, 'base64') : Buffer.from(decodeURIComponent(body), 'latin1'),
        ext: m[1].split('/')[1] ?? '',
      };
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(uri) || /^[/\\]/.test(uri))
      throw bad('This model points to files outside itself.');
    let rel: string;
    try {
      rel = decodeURIComponent(uri).replaceAll('\\', '/');
    } catch {
      throw bad();
    }
    if (rel.split('/').includes('..')) throw bad('This model points to files outside itself.');
    const data = files.get(base + rel);
    if (!data) throw bad('The download is missing a file the model needs.');
    return { data, ext: rel.slice(rel.lastIndexOf('.') + 1).toLowerCase() };
  };
  const parts: Uint8Array[] = [];
  let size = 0;
  const add = (d: Uint8Array) => {
    const offset = size;
    parts.push(d, new Uint8Array(pad4(d.length) - d.length));
    size += pad4(d.length);
    return offset;
  };
  const views = list(json.bufferViews).map(obj);
  const offsets = list(json.buffers).map((b) => {
    const { data } = resolve(obj(b).uri);
    const len = num(obj(b).byteLength);
    if (data.length < len) throw bad('The model data is incomplete.');
    return add(data.subarray(0, len));
  });
  for (const bv of views) {
    const shift = typeof bv.buffer === 'number' ? offsets[bv.buffer] : undefined;
    bv.byteOffset = num(bv.byteOffset) + (shift ?? 0);
    bv.buffer = 0;
  }
  for (const img of list(json.images).map(obj)) {
    if (img.uri === undefined) continue;
    const { data, ext } = resolve(img.uri);
    const mime = MIME[ext] ?? (/^(png|jpeg|webp)$/.test(ext) ? `image/${ext}` : '');
    if (!mime) throw bad('This model uses a picture format this app cannot read.');
    views.push({ buffer: 0, byteOffset: add(data), byteLength: data.length });
    img.bufferView = views.length - 1;
    img.mimeType = mime;
    delete img.uri;
  }
  json.bufferViews = views;
  json.buffers = [{ byteLength: size }];
  const bin = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    bin.set(p, at);
    at += p.length;
  }
  return packGlb(json, bin);
}

/** What the import dialog tells the owner about a cleaned model. */
export function glbReport(json: Json, bytes: number): ImportReport {
  const accessors = list(json.accessors);
  let triangles = 0;
  for (const mesh of list(json.meshes))
    for (const p of list(obj(mesh).primitives).map(obj)) {
      if ((p.mode ?? 4) !== 4) continue;
      const at = p.indices ?? obj(p.attributes).POSITION;
      triangles += Math.floor(
        num(obj(typeof at === 'number' ? accessors[at] : undefined).count) / 3,
      );
    }
  return {
    triangles,
    materials: list(json.materials).length,
    textures: list(json.textures).length,
    bytes,
  };
}
