import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Matrix4,
  Mesh,
  Texture,
  Vector3,
  type InstancedMesh,
  type Material,
  type Object3D,
} from 'three';
import { hasAlpha } from '@/features/cars/domain/car-optimise.utils';
import { isRecord } from '@/core/utils/guards.utils';
import { splitInterior, type InteriorOptions, type Soup } from './model-interior.utils';

/** The three.js side of `model-interior.utils.ts`: a scene as one triangle soup, and the same scene without the triangles that cannot be seen. */

/** One mesh, or one material range of a mesh, with its world matrix. */
type Piece = {
  name: string;
  geo: BufferGeometry;
  mat: Material;
  world: Matrix4;
  start: number;
  count: number;
};
export type InteriorScan = { soup: Soup; pieces: Piece[]; others: Object3D[] };
export type InteriorReport = { removed: number; total: number };

/** A material that hides nothing behind it: glass, a blend with a translucent picture, a cut-out. A blend that blends nothing is opaque. */
function seeThrough(m: Material, known: Map<Texture, boolean>): boolean {
  if (!isRecord(m)) return false;
  if (Number(m.transmission) > 0 || m.alphaTest || m.alphaMap) return true;
  if (!m.transparent) return false;
  if (m.opacity !== 1) return true;
  return m.map instanceof Texture && hasAlpha(m.map, known);
}

/** The visible triangle meshes of `root` (the walk of the optimiser: the root's own matrix counts) and what else it draws (instanced meshes, kept as they are). */
function collect(root: Object3D) {
  const list: Piece[] = [];
  const others: Object3D[] = [];
  const walk = (o: Object3D, parent: Matrix4) => {
    if (!o.visible) return;
    const local = o.matrixAutoUpdate
      ? new Matrix4().compose(o.position, o.quaternion, o.scale)
      : o.matrix;
    const world = parent.clone().multiply(local);
    const mesh = o as Mesh;
    if ((o as InstancedMesh).isInstancedMesh) {
      const copy = o.clone();
      copy.matrixAutoUpdate = false;
      copy.matrix.copy(world);
      others.push(copy);
    } else if (mesh.isMesh && mesh.geometry.getAttribute('position')) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const idx = mesh.geometry.index;
      const whole =
        Math.floor((idx ? idx.count : mesh.geometry.getAttribute('position').count) / 3) * 3;
      const ranges = Array.isArray(mesh.material)
        ? mesh.geometry.groups.map((g) => ({
            start: g.start,
            count: g.count,
            mat: mats[g.materialIndex ?? 0],
          }))
        : [{ start: 0, count: whole, mat: mats[0] }];
      for (const r of ranges) {
        const count = Math.floor(Math.min(r.count, whole - r.start) / 3) * 3;
        if (r.mat && count > 0)
          list.push({
            name: mesh.name,
            geo: mesh.geometry,
            mat: r.mat,
            world,
            start: r.start,
            count,
          });
      }
    }
    for (const c of o.children) walk(c, world);
  };
  walk(root, new Matrix4());
  return { list, others };
}

/** The scene as one soup of world space triangles. */
export function scanScene(root: Object3D): InteriorScan {
  const { list, others } = collect(root);
  const known = new Map<Texture, boolean>();
  const vertices = list.reduce((n, p) => n + p.geo.getAttribute('position').count, 0);
  const triangles = list.reduce((n, p) => n + p.count / 3, 0);
  const soup: Soup = {
    positions: new Float32Array(vertices * 3),
    index: new Uint32Array(triangles * 3),
    clear: new Uint8Array(triangles),
  };
  const v = new Vector3();
  let [base, tri] = [0, 0];
  for (const p of list) {
    const pos = p.geo.getAttribute('position');
    const idx = p.geo.index;
    for (let i = 0; i < pos.count; i++)
      v.fromBufferAttribute(pos, i)
        .applyMatrix4(p.world)
        .toArray(soup.positions, (base + i) * 3);
    for (let i = 0; i < p.count; i++)
      soup.index[tri * 3 + i] = base + (idx ? idx.getX(p.start + i) : p.start + i);
    if (seeThrough(p.mat, known)) soup.clear?.fill(1, tri, tri + p.count / 3);
    base += pos.count;
    tri += p.count / 3;
  }
  return { soup, pieces: list, others };
}

/** How many triangles of the scene cannot be seen from outside, and how many it has. */
export async function interiorReport(
  root: Object3D,
  options?: InteriorOptions,
): Promise<InteriorReport> {
  const { soup } = scanScene(root);
  const { removed } = await splitInterior(soup, options);
  return { removed: removed.length, total: soup.index.length / 3 };
}

/**
 * The scene without the triangles nobody can see: a new group of meshes with their world matrices, sharing the vertex data and the
 * materials of the source (which is not changed). With nothing to remove `root` itself comes back.
 */
export async function stripInterior(
  root: Object3D,
  options?: InteriorOptions,
): Promise<InteriorReport & { root: Object3D }> {
  const { soup, pieces, others } = scanScene(root);
  const { removed } = await splitInterior(soup, options);
  const total = soup.index.length / 3;
  if (!removed.length) return { root, removed: 0, total };
  const gone = new Uint8Array(total);
  for (const t of removed) gone[t] = 1;
  const out = new Group();
  let first = 0;
  for (const p of pieces) {
    const tris = p.count / 3;
    const idx = p.geo.index;
    const keep: number[] = [];
    for (let t = 0; t < tris; t++) {
      if (gone[first + t]) continue;
      for (let k = 0; k < 3; k++)
        keep.push(idx ? idx.getX(p.start + t * 3 + k) : p.start + t * 3 + k);
    }
    first += tris;
    if (!keep.length) continue;
    const geo = new BufferGeometry();
    for (const [name, attribute] of Object.entries(p.geo.attributes))
      geo.setAttribute(name, attribute);
    geo.setIndex(new BufferAttribute(Uint32Array.from(keep), 1));
    const mesh = new Mesh(geo, p.mat);
    mesh.name = p.name;
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(p.world);
    out.add(mesh);
  }
  for (const o of others) out.add(o);
  return { root: out, removed: removed.length, total };
}
