import { BufferAttribute, BufferGeometry, Mesh, Vector3, type Object3D } from 'three';

/**
 * Smaller vertex data for the optimiser's result, written by three's own exporter (a Uint16 or Int8 attribute is written with its
 * `normalized` flag, and the exporter adds KHR_mesh_quantization to `extensionsUsed` and `extensionsRequired` for positions and
 * normals). 32 bytes a vertex (three floats for the position, three for the normal, two for the uv) become 16 on the card:
 *
 * - position: Uint16 normalized over the mesh's box, with ONE scale for all three axes (the node scale), so the normals stay right
 *   under the node's matrix. The largest error is half a step of the longest side over 65535.
 * - normal: Int8 normalized (the shader normalizes again), uv: Uint16 normalized when every value is inside 0..1, else floats.
 * - index: Uint16 when the mesh has fewer than 65536 vertices.
 *
 * Everything that reads a model goes through `getX` and the node matrices (`Box3.setFromObject`, the cloth rig, the parts detector,
 * the batches), so it sees the same numbers as before.
 */
const U16 = 65535;
const I8 = 127;
/** A uv this far outside 0..1 is a tiling coordinate: that mesh keeps float uv. */
const UV_SLACK = 1e-5;

export type Quantised = { geometry: BufferGeometry; origin: Vector3; scale: number };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** A copy of `src` with quantised attributes, and the translation and uniform scale the mesh needs to put the positions back. */
export function quantiseGeometry(src: BufferGeometry): Quantised {
  const out = new BufferGeometry();
  const pos = src.getAttribute('position');
  const [lo, hi] = [
    new Vector3(Infinity, Infinity, Infinity),
    new Vector3(-Infinity, -Infinity, -Infinity),
  ];
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    lo.min(v);
    hi.max(v);
  }
  const scale = Math.max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z, 1e-9);
  const p = new Uint16Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).sub(lo);
    p.set(
      [
        Math.round((v.x / scale) * U16),
        Math.round((v.y / scale) * U16),
        Math.round((v.z / scale) * U16),
      ],
      i * 3,
    );
  }
  out.setAttribute('position', new BufferAttribute(p, 3, true));

  const nor = src.getAttribute('normal');
  if (nor) {
    const n = new Int8Array(nor.count * 3);
    for (let i = 0; i < nor.count; i++) {
      v.fromBufferAttribute(nor, i).normalize();
      n.set([Math.round(v.x * I8), Math.round(v.y * I8), Math.round(v.z * I8)], i * 3);
    }
    out.setAttribute('normal', new BufferAttribute(n, 3, true));
  }

  const uv = src.getAttribute('uv');
  if (uv) {
    const flat = Float32Array.from({ length: uv.count * 2 }, (_, k) =>
      uv.getComponent((k / 2) | 0, k % 2),
    );
    const inside = flat.every((c) => c >= -UV_SLACK && c <= 1 + UV_SLACK);
    out.setAttribute(
      'uv',
      inside
        ? new BufferAttribute(
            Uint16Array.from(flat, (c) => Math.round(clamp01(c) * U16)),
            2,
            true,
          )
        : new BufferAttribute(flat, 2),
    );
  }

  const index = src.getIndex();
  if (index) {
    out.setIndex(
      new BufferAttribute(
        pos.count < 65536 ? Uint16Array.from(index.array) : Uint32Array.from(index.array),
        1,
      ),
    );
  }
  return { geometry: out, origin: lo, scale };
}

/**
 * Quantises every mesh under `root` in place (the optimiser's own result: the meshes sit at the origin with no scale). A geometry that
 * several meshes share (the near and far group of a small part) is quantised once. The replaced geometries are freed.
 */
export function quantiseRoot(root: Object3D): void {
  const done = new Map<BufferGeometry, Quantised>();
  root.traverse((o) => {
    if (!(o instanceof Mesh) || !o.geometry.getAttribute('position')) return;
    const old = o.geometry;
    let q = done.get(old);
    if (!q) {
      q = quantiseGeometry(old);
      done.set(old, q);
    }
    o.geometry = q.geometry;
    o.position.copy(q.origin);
    o.scale.setScalar(q.scale);
  });
  for (const old of done.keys()) old.dispose();
}
