import { deflateRawSync } from 'node:zlib';

// Builders for the files and Sketchfab replies the models tests work with.

export const uid = (n: number) => n.toString(16).padStart(32, '0');
export const pad4 = (n: number) => (n + 3) & ~3;

export const TRIANGLE = new Uint8Array(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer);

/** A tiny GLB: one triangle, one material. `over` patches the JSON. */
export function glb(
  over: Record<string, unknown> = {},
  bin: Uint8Array | null = TRIANGLE,
  rawJson?: string,
): Uint8Array {
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [
      {
        mesh: 0,
        name: 'tri',
        camera: 0,
        extras: { secret: 1 },
        extensions: { KHR_lights_punctual: { light: 0 } },
      },
    ],
    cameras: [{ type: 'perspective', perspective: { yfov: 1, znear: 0.1 } }],
    animations: [{ channels: [], samplers: [] }],
    meshes: [
      { name: 'tri', primitives: [{ attributes: { POSITION: 0 }, material: 0 }], extras: { a: 1 } },
    ],
    materials: [{ name: 'paint', extras: { b: 2 } }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [0, 0, 0],
        max: [1, 1, 0],
      },
    ],
    bufferViews: [{ buffer: 0, byteLength: 36 }],
    buffers: [{ byteLength: 36 }],
    extensions: { KHR_lights_punctual: { lights: [{ type: 'point' }] } },
    extensionsUsed: ['KHR_lights_punctual'],
    ...over,
  };
  const j = new TextEncoder().encode(rawJson ?? JSON.stringify(json));
  const jl = pad4(j.length);
  const bl = bin ? pad4(bin.length) : 0;
  const total = 12 + 8 + jl + (bin ? 8 + bl : 0);
  const out = new Uint8Array(total).fill(0x20);
  const v = new DataView(out.buffer);
  v.setUint32(0, 0x46546c67, true);
  v.setUint32(4, 2, true);
  v.setUint32(8, total, true);
  v.setUint32(12, jl, true);
  v.setUint32(16, 0x4e4f534a, true);
  out.set(j, 20);
  if (bin) {
    out.fill(0, 20 + jl);
    v.setUint32(20 + jl, bl, true);
    v.setUint32(24 + jl, 0x004e4942, true);
    out.set(bin, 28 + jl);
  }
  return out;
}

export const parts = (g: Uint8Array) => {
  const v = new DataView(g.buffer, g.byteOffset, g.byteLength);
  const jl = v.getUint32(12, true);
  return {
    json: JSON.parse(new TextDecoder().decode(g.subarray(20, 20 + jl))),
    jl,
    length: g.length,
    declared: v.getUint32(8, true),
  };
};

/** Minimal zip writer (crc is not checked by the reader). */
export function zip(entries: { name: string; data: Uint8Array; stored?: boolean }[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const name = new TextEncoder();
  for (const e of entries) {
    const body = e.stored ? e.data : deflateRawSync(e.data);
    const n = name.encode(e.name);
    const lh = new Uint8Array(30 + n.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, e.stored ? 0 : 8, true);
    lv.setUint32(18, body.length, true);
    lv.setUint32(22, e.data.length, true);
    lv.setUint16(26, n.length, true);
    lh.set(n, 30);
    const ch = new Uint8Array(46 + n.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, e.stored ? 0 : 8, true);
    cv.setUint32(20, body.length, true);
    cv.setUint32(24, e.data.length, true);
    cv.setUint16(28, n.length, true);
    cv.setUint32(42, offset, true);
    ch.set(n, 46);
    central.push(ch);
    chunks.push(lh, body);
    offset += lh.length + body.length;
  }
  const cdSize = central.reduce((s, c) => s + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  const all = [...chunks, ...central, eocd];
  const out = new Uint8Array(all.reduce((s, c) => s + c.length, 0));
  let at = 0;
  for (const c of all) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

export const enc = (o: unknown) => new TextEncoder().encode(JSON.stringify(o));
export const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5]);
export const gltfDoc = (over: Record<string, unknown> = {}) => ({
  asset: { version: '2.0' },
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
  materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
  textures: [{ source: 0 }],
  images: [{ uri: 'textures/a.png' }],
  accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
  bufferViews: [{ buffer: 0, byteLength: 36 }],
  buffers: [{ uri: 'scene.bin', byteLength: 36 }],
  ...over,
});
export const gltfZip = (
  doc = gltfDoc(),
  extra: { name: string; data: Uint8Array; stored?: boolean }[] = [],
) =>
  zip([
    { name: 'scene.gltf', data: enc(doc) },
    { name: 'scene.bin', data: TRIANGLE, stored: true },
    { name: 'textures/a.png', data: PNG },
    ...extra,
  ]);

export type Hit = Record<string, unknown>;
export const LABEL = {
  by: 'CC Attribution',
  'by-sa': 'CC Attribution-ShareAlike',
  cc0: 'CC0 Public Domain',
};
export const hit = (n: number, label: string, over: Hit = {}): Hit => ({
  uid: uid(n),
  name: `Car ${n}`,
  viewerUrl: `https://sketchfab.com/3d-models/car-${uid(n)}`,
  faceCount: 1000 * n,
  likeCount: n,
  viewCount: 100 + n,
  publishedAt: '2020-05-17T10:00:00.000000Z',
  tags: [{ slug: 'SUV' }, { slug: 'asx' }],
  isDownloadable: true,
  isAgeRestricted: false,
  license: { label },
  user: { username: 'jane', displayName: 'Jane Doe', profileUrl: 'https://sketchfab.com/jane' },
  thumbnails: {
    images: [
      { width: 64, url: 'https://img/64' },
      { width: 256, url: 'https://img/256' },
      { width: 720, url: 'https://img/720' },
    ],
  },
  archives: { glb: { size: 5_000_000, textureCount: 3, textureMaxResolution: 2048 } },
  ...over,
});
