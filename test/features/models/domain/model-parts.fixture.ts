import type { BufferGeometry } from 'three';
import {
  BoxGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Material,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Synthetic models for the Split parts tests: three scenes built directly (GLTFExporter needs a browser).

export const CARCASS = new MeshStandardMaterial({ name: 'carcass' });
export const DOOR = new MeshStandardMaterial({ name: 'door' });
export const SPARE = new MeshStandardMaterial({ name: 'spare' });

/** The template shape: root > scene > nodes. */
export function template(...nodes: Object3D[]): Group {
  const scene = new Group();
  scene.name = 'scene';
  scene.add(...nodes);
  const root = new Group();
  root.add(scene);
  root.updateMatrixWorld(true);
  return root;
}

export function placed<T extends Object3D>(o: T, x: number, z = 0, name = ''): T {
  o.position.set(x, 0, z);
  o.name = name;
  return o;
}

/** 12 triangles, 24 vertices (faces do not share vertices, like a real export). */
export const cubeGeometry = (size = 0.3) => new BoxGeometry(size, size, size);

/** A cube cut in two: the four sides (8 triangles) and the top and bottom (4 triangles). Both halves keep all 24 vertices. */
export function halves(size = 0.3): [BufferGeometry, BufferGeometry] {
  const whole = cubeGeometry(size);
  const index = Array.from(whole.getIndex()?.array ?? []); // faces in order +x -x +y -y +z -z, 6 indices each
  return [
    whole.clone().setIndex([...index.slice(0, 12), ...index.slice(24)]),
    whole.clone().setIndex(index.slice(12, 24)),
  ];
}

export const moved = (g: BufferGeometry, x: number, z = 0) =>
  g.clone().applyMatrix4(new Matrix4().makeTranslation(x, 0, z));

/** Cubes at the given x positions merged into one geometry. */
export function mergedCubes(xs: number[], size = 0.3, segments = 1): BufferGeometry {
  const merged = mergeGeometries(
    xs.map((x) => moved(new BoxGeometry(size, size, size, segments, segments, segments), x)),
  );
  if (!merged) throw new Error('nothing merged');
  return merged;
}

/** The "near" group an optimised file has: one mesh per material, all at the origin. */
export function nearGroup(...meshes: Mesh[]): Group {
  const near = new Group();
  near.name = 'near';
  near.add(...meshes);
  const root = new Group();
  root.add(near);
  root.updateMatrixWorld(true);
  return root;
}

export const meshOf = (g: BufferGeometry, m: Material, name = '') => {
  const mesh = new Mesh(g, m);
  mesh.name = name;
  return mesh;
};
