import {
  Mesh,
  type BufferAttribute,
  type BufferGeometry,
  type InterleavedBufferAttribute,
  type Material,
  type Object3D,
} from 'three';
import type { SkinProjection } from './model-skin.utils';

/**
 * Where a skin picture lands on a model. Two projections (`SkinMaterial.proj`):
 * - `uv`: through the model's own UVs. The shared skin textures have their TOP row at v = 1 (three's own convention for canvas and
 *   `flipY` pictures) while glTF UVs have v = 0 at the top of a picture, so the transform flips v once (negative repeat y, opposite turn).
 * - `box`: no UVs at all. Metres from the mesh's own axes at its real scaled size: the dominant axis of the face normal drops, the other two
 *   are the picture's coordinates (x, y on a front face: v runs up). A 30 cm cabinet and a 2 m wardrobe show the same grain size, and the grain
 *   follows the piece when it is moved or turned (the same idea as `applyWorldUV` space "part" in src/features/scene3d/domain/pbr.utils.ts).
 *
 * `boxUv` below is the single source of truth of the maths; `BOX_UV_VERTEX` is the same rule in GLSL (the test pins the two together).
 */

export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];

/** The face normal's dominant axis: 0 = x, 1 = y, 2 = z. A tie goes to x, then to y (the GLSL below says the same, in the same order). */
export function boxAxis(normal: Vec3): 0 | 1 | 2 {
  const [x, y, z] = [Math.abs(normal[0]), Math.abs(normal[1]), Math.abs(normal[2])];
  return x >= y && x >= z ? 0 : y >= z ? 1 : 2;
}

/** The two metre coordinates of a point on a face: scaled position, the dominant normal axis dropped (x face: z, y; y face: x, z; z face: x, y). */
export function boxMetres(position: Vec3, normal: Vec3, scale: Vec3): Vec2 {
  const p = [position[0] * scale[0], position[1] * scale[1], position[2] * scale[2]] as const;
  const axis = boxAxis(normal);
  return axis === 0 ? [p[2], p[1]] : axis === 1 ? [p[0], p[2]] : [p[0], p[1]];
}

/** What a skin sets on its textures (`repeat`, `rotation`, `offset`, `center` of three's Texture). */
export type UvTransform = { repeat: Vec2; rotation: number; offset: Vec2; centre: Vec2 };

const RAD = Math.PI / 180;
const CENTRE: Vec2 = [0.5, 0.5];

/**
 * The texture transform of a skin. `uv`: `rep` per UV square, with the v flip described above (negative repeat y, rotation turned the other
 * way, so a positive `rot` looks the same in both projections). `box`: `rep` tiles per metre, no flip (box v already runs up).
 */
export function skinTransform(
  proj: SkinProjection,
  rep: Vec2,
  rotDeg: number,
  off: Vec2,
): UvTransform {
  const flip = proj === 'uv' ? -1 : 1;
  return {
    repeat: [rep[0], rep[1] * flip],
    rotation: rotDeg * RAD * flip,
    offset: off,
    centre: CENTRE,
  };
}

/** What three's `Texture.updateMatrix` (Matrix3.setUvTransform) does to a coordinate: about the centre, rotate, then scale, then offset. */
export function applyUvTransform(t: UvTransform, uv: Vec2): Vec2 {
  const [c, s] = [Math.cos(t.rotation), Math.sin(t.rotation)];
  const [dx, dy] = [uv[0] - t.centre[0], uv[1] - t.centre[1]];
  return [
    t.repeat[0] * (c * dx + s * dy) + t.centre[0] + t.offset[0],
    t.repeat[1] * (-s * dx + c * dy) + t.centre[1] + t.offset[1],
  ];
}

/** The picture coordinate of a point of a mesh in box projection: `rep` tiles per metre, then `rot` degrees about the centre and the offset, as the texture's own transform does it. */
export function boxUv(
  position: Vec3,
  normal: Vec3,
  scale: Vec3,
  rep: Vec2 = [1, 1],
  rotDeg = 0,
  off: Vec2 = [0, 0],
): Vec2 {
  return applyUvTransform(
    skinTransform('box', rep, rotDeg, off),
    boxMetres(position, normal, scale),
  );
}

/** A material's picture slots that follow the skin's mapping in box projection, with the vertex shader names of three's `uv_vertex` chunk. */
export const BOX_UV_SLOTS = [
  ['map', 'USE_MAP', 'vMapUv', 'mapTransform'],
  ['normalMap', 'USE_NORMALMAP', 'vNormalMapUv', 'normalMapTransform'],
  ['roughnessMap', 'USE_ROUGHNESSMAP', 'vRoughnessMapUv', 'roughnessMapTransform'],
  ['metalnessMap', 'USE_METALNESSMAP', 'vMetalnessMapUv', 'metalnessMapTransform'],
  ['aoMap', 'USE_AOMAP', 'vAoMapUv', 'aoMapTransform'],
] as const;

/**
 * Inserted after `#include <uv_vertex>`: the same rule as `boxAxis` / `boxMetres`, then each picture's own transform (repeat, turn, offset) on top, so
 * the texture matrix keeps working. The scale is the length of the model matrix columns (the mesh's real size, parents included).
 */
export const BOX_UV_VERTEX = /* glsl */ `
{
  vec3 skSc = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  vec3 skAn = abs(normal);
  vec3 skP = position * skSc;
  vec2 skQ = skP.xy;
  if (skAn.x >= skAn.y && skAn.x >= skAn.z) skQ = skP.zy;
  else if (skAn.y >= skAn.z) skQ = skP.xz;
${BOX_UV_SLOTS.map(([, use, varying, transform]) => `  #ifdef ${use}\n  ${varying} = (${transform} * vec3(skQ, 1.0)).xy;\n  #endif`).join('\n')}
}
`;

/** One program for every box projected clone (their uniforms and textures are their own): a constant cache key, set by `patchBoxUv`. */
export const BOX_UV_KEY = 'skinBoxUv';

/** Make `material` map its pictures by `BOX_UV_VERTEX`. Material.copy does not carry this over to a clone, so it is set on each clone. */
export function patchBoxUv(material: Material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>\n${BOX_UV_VERTEX}`,
    );
  };
  material.customProgramCacheKey = () => BOX_UV_KEY;
  material.needsUpdate = true;
}

/** How usable a material's UVs are for a skin: `missing` (a mesh has no `uv`) and `degenerate` (they exist but cover no area: every one the same, a point or a line) both want the box projection. */
export type UvHealth = 'ok' | 'missing' | 'degenerate';

const MAX_TRIANGLES = 3000; // per mesh and material: sampled evenly, so a 100k triangle model costs a few thousand reads
const MIN_AREA = 1e-6; // of the unit UV square
const FLAT = 1e-12; // a triangle whose doubled area is below this is a line or a point

type UvRange = { start: number; count: number };

const trianglesOf = (r: UvRange): number[] => {
  const n = Math.floor(r.count / 3);
  const step = Math.max(1, Math.ceil(n / MAX_TRIANGLES));
  const out: number[] = [];
  for (let t = 0; t < n; t += step) out.push(r.start + t * 3);
  return out;
};

function healthOf(g: BufferGeometry, range: UvRange): UvHealth {
  const uv = g.getAttribute('uv') as BufferAttribute | InterleavedBufferAttribute | undefined;
  if (!uv || uv.count === 0) return 'missing';
  const index = g.getIndex();
  const vertex = (i: number) => (index ? index.getX(i) : i);
  let [minU, minV, maxU, maxV] = [Infinity, Infinity, -Infinity, -Infinity];
  let area = 0;
  let any = false;
  for (const first of trianglesOf(range)) {
    const p = [0, 1, 2].map((k) => vertex(first + k));
    if (p.some((v) => v >= uv.count)) continue;
    any = true;
    const [u, v] = [p.map((i) => uv.getX(i)), p.map((i) => uv.getY(i))];
    minU = Math.min(minU, ...u);
    maxU = Math.max(maxU, ...u);
    minV = Math.min(minV, ...v);
    maxV = Math.max(maxV, ...v);
    area = Math.max(area, Math.abs((u[1] - u[0]) * (v[2] - v[0]) - (u[2] - u[0]) * (v[1] - v[0])));
  }
  if (!any) return 'missing';
  return (maxU - minU) * (maxV - minV) < MIN_AREA || area < FLAT ? 'degenerate' : 'ok';
}

const SEVERITY: UvHealth[] = ['ok', 'degenerate', 'missing'];

/** The triangle ranges of each material of a mesh (a multi material mesh keeps its draw groups; a single material takes all). */
function rangesOf(mesh: Mesh): [Material, UvRange][] {
  const g = mesh.geometry;
  const whole = { start: 0, count: g.getIndex()?.count ?? g.getAttribute('position')?.count ?? 0 };
  if (!Array.isArray(mesh.material)) return [[mesh.material, whole]];
  const mats = mesh.material;
  if (g.groups.length === 0) return mats[0] ? [[mats[0], whole]] : [];
  return g.groups.flatMap((grp) => {
    const m = mats[grp.materialIndex ?? 0];
    return m ? [[m, { start: grp.start, count: grp.count }] as [Material, UvRange]] : [];
  });
}

/**
 * The UV health of every material under `root`. A material several meshes use is as bad as its worst mesh. Samples at most a few thousand triangles per mesh,
 * so it is cheap on any model. The skin chooser uses it to suggest the box projection.
 */
export function uvHealth(root: Object3D): Map<Material, UvHealth> {
  const out = new Map<Material, UvHealth>();
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const [m, range] of rangesOf(o)) {
      const h = healthOf(o.geometry, range);
      const seen = out.get(m);
      if (!seen || SEVERITY.indexOf(h) > SEVERITY.indexOf(seen)) out.set(m, h);
    }
  });
  return out;
}
