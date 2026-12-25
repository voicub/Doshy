import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Matrix3,
  Matrix4,
  Mesh,
  Vector3,
  type Object3D,
} from 'three';
import { countTriangles } from '@/features/cars/domain/car-optimise.utils';
import { glbStats } from './glb-stats.utils';
import type { ImportDetail } from './model-finder.model';
import { optimiseModelRoot } from './model-optimise.utils';
import type { PartPiece, PartsDetection } from './model-parts.model';

/**
 * A copy of the triangles `tris` of `src` (all of them when null) with `m` baked into position and normal: compact, indexed, only
 * position, normal and uv. A mirroring matrix (negative determinant) flips the winding so faces keep facing out.
 */
function subsetGeometry(src: BufferGeometry, m: Matrix4, tris: Uint32Array | null): BufferGeometry {
  const pos = src.getAttribute('position');
  const nor = src.getAttribute('normal');
  const uv = src.getAttribute('uv');
  const idx = src.getIndex();
  const n = (tris ? tris.length : Math.floor((idx ? idx.count : pos.count) / 3)) * 3;
  const remap = new Int32Array(pos.count).fill(-1);
  const order: number[] = [];
  const index = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const corner = (tris ? tris[Math.floor(i / 3)] : Math.floor(i / 3)) * 3 + (i % 3);
    const v = idx ? idx.getX(corner) : corner;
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
    if (uv) [u[to * 2], u[to * 2 + 1]] = [uv.getX(from), uv.getY(from)];
  });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(p, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(nn, 3));
  if (uv) geo.setAttribute('uv', new Float32BufferAttribute(u, 2));
  geo.setIndex(new BufferAttribute(index, 1));
  if (!nor) geo.computeVertexNormals();
  return geo;
}

/** A scene with ONLY the chosen parts: one mesh per piece, positions in the root's space, identity matrices, the source materials shared. */
export function partsScene(
  root: Object3D,
  detection: PartsDetection,
  ids: readonly string[],
): Group {
  root.updateMatrixWorld(true);
  const rootInverse = new Matrix4().copy(root.matrixWorld).invert();
  const out = new Group();
  const pieces: PartPiece[] = ids.flatMap((id) => {
    const part = detection.parts.find((p) => p.id === id);
    if (!part) throw new Error(`There is no part ${id} in this model.`);
    return part.pieces;
  });
  for (const { mesh, tris } of pieces) {
    const world = new Matrix4().copy(rootInverse).multiply(mesh.matrixWorld);
    const copy = new Mesh(subsetGeometry(mesh.geometry, world, tris), mesh.material);
    copy.name = mesh.name;
    out.add(copy);
  }
  return out;
}

/** The same for one part, for the dialog's preview. The caller frees it with `disposePartObject`. */
export const buildPartObject = (root: Object3D, detection: PartsDetection, id: string): Group =>
  partsScene(root, detection, [id]);

/** Frees the geometries `partsScene` / `buildPartObject` made (the materials belong to the source model and stay). */
export function disposePartObject(o: Object3D): void {
  o.traverse((child) => {
    if (child instanceof Mesh) child.geometry.dispose();
  });
}

export type ExtractedParts = { glb: ArrayBuffer; size: Vector3; triangles: number };

/**
 * The chosen parts as a new, optimised GLB (the import optimiser: merged per material, near and far levels, picture caps and JPEG of
 * `detail`; only the materials and pictures still used are written). `size` is the subset's size in the file's own metres; the new file
 * is centred and put on the floor when it is parsed (`parseModel`). Needs a browser (canvas, FileReader), like the optimiser.
 */
export async function extractParts(
  root: Object3D,
  detection: PartsDetection,
  ids: readonly string[],
  detail: ImportDetail,
  onStep?: (fraction: number, label: string) => void,
): Promise<ExtractedParts> {
  const scene = partsScene(root, detection, ids);
  try {
    if (!scene.children.length) throw new Error('Choose at least one part.');
    const size = new Box3().setFromObject(scene).getSize(new Vector3());
    const glb = await optimiseModelRoot(scene, detail, onStep);
    onStep?.(1, 'Done');
    return { glb, size, triangles: glbStats(glb)?.triangles ?? countTriangles(scene) };
  } finally {
    disposePartObject(scene);
  }
}
