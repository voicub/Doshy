import { describe, expect, it } from 'vitest';
import { glbStats, imageSize } from '@/features/models/domain/glb-stats.utils';
import { glb } from './model-files.fixture';

type Json = Record<string, unknown>;

const pad4 = (n: number) => (n + 3) & ~3;
const zeros = (n: number) => Array<number>(n).fill(0);
const be16 = (n: number) => [(n >> 8) & 255, n & 255];
const be32 = (n: number) => [...be16(n >>> 16), ...be16(n & 0xffff)];
const le16 = (n: number) => [n & 255, (n >> 8) & 255];
const le24 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const riff = (kind: string, rest: number[]) => [
  ...ascii('RIFF'),
  ...zeros(4),
  ...ascii('WEBP'),
  ...ascii(kind),
  ...zeros(4),
  ...rest,
];

/** The first bytes of a picture of the given size: all the header the reader looks at. */
const png = (w: number, h: number) => [
  ...[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...be32(13), ...ascii('IHDR')],
  ...be32(w),
  ...be32(h),
  ...[8, 6, 0, 0, 0],
];
const jpeg = (w: number, h: number) => [
  ...[0xff, 0xd8, 0xff, 0xe0, 0x00, 0x06, ...zeros(4)], // an APP0 block in front of the frame header
  ...[0xff, 0xc2, 0x00, 0x0b, 8, ...be16(h), ...be16(w), 1, 1, 0x11, 0],
];
const webpLossy = (w: number, h: number) =>
  riff('VP8 ', [...zeros(3), 0x9d, 0x01, 0x2a, ...le16(w), ...le16(h)]);
const webpLossless = (w: number, h: number) => {
  const bits = ((w - 1) & 0x3fff) | (((h - 1) & 0x3fff) << 14);
  const head = [0x2f, bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, bits >>> 24];
  return riff('VP8L', [...head, ...zeros(8)]);
};
const webpExtended = (w: number, h: number) =>
  riff('VP8X', [...zeros(4), ...le24(w - 1), ...le24(h - 1), ...zeros(2)]);

/** A GLB around `json`; `bin` is the binary chunk (omitted when empty). */
function build(json: Json, bin: number[] = []): Uint8Array {
  const j = new TextEncoder().encode(JSON.stringify(json));
  const jl = pad4(j.length);
  const bl = pad4(bin.length);
  const total = 12 + 8 + jl + (bin.length ? 8 + bl : 0);
  const out = new Uint8Array(total).fill(0x20);
  const v = new DataView(out.buffer);
  v.setUint32(0, 0x46546c67, true);
  v.setUint32(4, 2, true);
  v.setUint32(8, total, true);
  v.setUint32(12, jl, true);
  v.setUint32(16, 0x4e4f534a, true);
  out.set(j, 20);
  if (bin.length) {
    v.setUint32(20 + jl, bl, true);
    v.setUint32(24 + jl, 0x004e4942, true);
    out.fill(0, 28 + jl);
    out.set(bin, 28 + jl);
  }
  return out;
}

const mesh = (primitives: Json[]) => ({ primitives });
/** An indexed triangle list: `tris` triangles through `verts` vertices. */
const accessors = [
  { count: 9 }, // 0: 3 triangles of indices
  { count: 6 }, // 1: 6 positions
  { count: 30 }, // 2: 10 triangles of indices
];
const base = (over: Json): Json => ({
  asset: { version: '2.0' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  accessors,
  ...over,
});

describe('glbStats', () => {
  it('counts triangles from the indices, or from the positions when there are none', () => {
    const json = base({
      nodes: [{ mesh: 0 }],
      meshes: [
        mesh([
          { attributes: { POSITION: 1 }, indices: 0, material: 0 },
          { attributes: { POSITION: 1 }, material: 0 },
        ]),
      ],
      materials: [{}],
    });

    const s = glbStats(build(json));

    expect(s).toMatchObject({
      triangles: 3 + 2,
      farTriangles: null,
      drawCalls: 2,
      materials: 1,
      textures: 0,
      textureBytes: 0,
      textureMax: 0,
    });
    expect(s?.fileBytes).toBe(build(json).byteLength);
  });

  it('counts a mesh once per node that uses it, also under a parent', () => {
    const json = base({
      nodes: [{ children: [1, 2] }, { mesh: 0 }, { mesh: 0, children: [3] }, { mesh: 1 }],
      meshes: [
        mesh([{ attributes: { POSITION: 1 }, indices: 0 }]),
        mesh([{ attributes: { POSITION: 1 }, indices: 2 }]),
      ],
    });

    const s = glbStats(build(json));

    expect(s?.triangles).toBe(3 + 3 + 10);
    expect(s?.drawCalls).toBe(3);
    expect(s?.materials).toBe(1); // the default material
  });

  it('ignores primitives that are not triangle lists', () => {
    const json = base({
      nodes: [{ mesh: 0 }],
      meshes: [
        mesh([
          { attributes: { POSITION: 1 }, mode: 1 },
          { attributes: { POSITION: 1 }, mode: 4, indices: 0 },
        ]),
      ],
    });

    expect(glbStats(build(json))).toMatchObject({ triangles: 3, drawCalls: 1 });
  });

  it('counts only the "near" subtree as the model and the "far" subtree as farTriangles', () => {
    const json = base({
      nodes: [
        { children: [1, 2] },
        { name: 'near', children: [3] },
        { name: 'far', children: [4] },
        { mesh: 1 },
        { mesh: 0 },
      ],
      meshes: [
        mesh([{ attributes: { POSITION: 1 }, indices: 0 }]),
        mesh([
          { attributes: { POSITION: 1 }, indices: 2, material: 0 },
          { attributes: { POSITION: 1 }, indices: 2, material: 1 },
        ]),
      ],
      materials: [{}, {}],
    });

    expect(glbStats(build(json))).toMatchObject({
      triangles: 20,
      farTriangles: 3,
      drawCalls: 2,
      materials: 3, // both levels share the file: two near materials and the default one of the far mesh
    });
  });

  it('measures pictures of every kind once each, with mipmaps', () => {
    const pics = [
      png(512, 256),
      jpeg(1024, 512),
      webpLossy(64, 32),
      webpLossless(100, 50),
      webpExtended(300, 200),
    ];
    const bin: number[] = [];
    const bufferViews = pics.map((p) => {
      const view = { buffer: 0, byteOffset: bin.length, byteLength: p.length };
      bin.push(...p, ...Array(pad4(p.length) - p.length).fill(0));
      return view;
    });
    const json = base({
      nodes: [{ mesh: 0 }],
      meshes: [mesh([{ attributes: { POSITION: 1 }, indices: 0, material: 0 }])],
      materials: [
        {
          pbrMetallicRoughness: {
            baseColorTexture: { index: 0 },
            metallicRoughnessTexture: { index: 1 },
          },
          normalTexture: { index: 2 },
          emissiveTexture: { index: 3 },
          extensions: { KHR_materials_clearcoat: { clearcoatTexture: { index: 4 } } },
        },
      ],
      textures: [
        { source: 0 },
        { source: 1 },
        { source: 1 },
        { source: 3 },
        { extensions: { EXT_texture_webp: { source: 4 } } },
      ],
      images: pics.map((_, i) => ({ bufferView: i, mimeType: 'image/png' })),
      bufferViews,
    });

    const s = glbStats(build(json, bin));

    const mip = (w: number, h: number) => Math.round(w * h * 4 * (4 / 3));
    expect(s?.textures).toBe(4); // images 0, 1, 3 and 4 (image 2 is not used)
    expect(s?.textureBytes).toBe(mip(512, 256) + mip(1024, 512) + mip(100, 50) + mip(300, 200));
    expect(s?.textureMax).toBe(1024);
  });

  it('counts a picture it cannot measure (a link, unknown format) but adds no bytes', () => {
    const json = base({
      nodes: [{ mesh: 0 }],
      meshes: [mesh([{ attributes: { POSITION: 1 }, material: 0 }])],
      materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
      textures: [{ source: 0 }],
      images: [{ uri: 'data:image/png;base64,AAAA' }],
    });

    expect(glbStats(build(json))).toMatchObject({ textures: 1, textureBytes: 0, textureMax: 0 });
  });

  it('works on the one triangle test file and on a view into a bigger buffer', () => {
    const file = glb();
    const inside = new Uint8Array(file.length + 10);
    inside.set(file, 7);

    expect(glbStats(file)?.triangles).toBe(1);
    expect(glbStats(inside.subarray(7, 7 + file.length))?.triangles).toBe(1);
    expect(glbStats(file.slice().buffer)?.fileBytes).toBe(file.length);
  });

  it('is null for anything that is not a GLB, and never throws on damaged input', () => {
    const good = build(
      base({ nodes: [{ mesh: 0 }], meshes: [mesh([{ attributes: { POSITION: 1 } }])] }),
      [1, 2, 3, 4],
    );
    const wrongMagic = good.slice();
    wrongMagic[0] = 0;
    const version1 = good.slice();
    new DataView(version1.buffer).setUint32(4, 1, true);
    const hugeChunk = good.slice();
    new DataView(hugeChunk.buffer).setUint32(12, 0xffffff, true);
    const notJson = build({}).slice();
    notJson[20] = 0x7b + 1; // "|" instead of "{"

    for (const bad of [
      new Uint8Array(0),
      new Uint8Array(19),
      wrongMagic,
      version1,
      hugeChunk,
      notJson,
    ])
      expect(glbStats(bad)).toBeNull();
    expect(glbStats(new TextEncoder().encode('{"asset":{"version":"2.0"}}'))).toBeNull();
    expect(glbStats(new ArrayBuffer(0))).toBeNull();
    for (let n = 0; n < good.length; n++) expect(() => glbStats(good.subarray(0, n))).not.toThrow();
  });

  it('survives hostile structure: wrong types, cycles, a node tree that fans out', () => {
    const cycle = base({
      nodes: [{ mesh: 0, children: [0] }],
      meshes: [mesh([{ attributes: {} }])],
    });
    const wrongTypes = base({
      nodes: [{ mesh: 'x', children: 'y' }, 7, null],
      meshes: 'nope',
      accessors: [null, 'a'],
      scenes: [{ nodes: ['q', 0, 99] }],
    });
    const fan = base({
      nodes: Array.from({ length: 40 }, (_, i) => ({ children: [i + 1, i + 1], mesh: 0 })),
      meshes: [mesh([{ attributes: { POSITION: 1 } }])],
    });

    expect(glbStats(build(cycle))).toBeNull(); // the walk gives up instead of looping
    expect(glbStats(build(wrongTypes))).toMatchObject({ triangles: 0, drawCalls: 0 });
    expect(glbStats(build(fan))).toBeNull(); // 2^40 visits would be needed
  });

  it('walks every node that is not a child when the file lists no scene', () => {
    const json = {
      asset: { version: '2.0' },
      accessors,
      nodes: [{ mesh: 0 }, { mesh: 0 }],
      meshes: [mesh([{ attributes: { POSITION: 1 } }])],
    };

    expect(glbStats(build(json))?.triangles).toBe(4);
  });
});

describe('imageSize', () => {
  it('reads the size of a picture, and nothing from anything else', () => {
    expect(imageSize(Uint8Array.from(png(7, 9)))).toEqual([7, 9]);
    expect(imageSize(Uint8Array.from(jpeg(70, 90)))).toEqual([70, 90]);
    expect(imageSize(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9]))).toBeNull();
    expect(imageSize(Uint8Array.from([0xff, 0xd8, 0xff, 0xda, 0, 2, 0, 0]))).toBeNull();
    expect(imageSize(new Uint8Array(0))).toBeNull();
  });
});
