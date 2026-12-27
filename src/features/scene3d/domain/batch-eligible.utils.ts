import type { BufferGeometry, Material, MeshStandardMaterial } from 'three';

/**
 * Which pieces of the scene may be drawn as members of a `BatchedMesh` (one draw call per material for many pieces), and how they are grouped. Pure: no scene.
 * A batch member needs a plain opaque standard or physical material (the batch adds two samplers to its shader and an instance matrix to its vertex stage) and
 * a geometry with the same attributes as the others in its batch.
 */

/** The pictures a standard or physical material samples (each one is a texture unit in its fragment shader). */
const MAP_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'bumpMap',
  'alphaMap',
  'lightMap',
  'displacementMap',
  'envMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'specularColorMap',
  'specularIntensityMap',
  'iridescenceMap',
  'iridescenceThicknessMap',
  'anisotropyMap',
  'transmissionMap',
  'thicknessMap',
] as const;

/** Texture units the batch itself needs in a material's shader: the matrices and the draw order picture; with instance colours a third, the colours. */
export const BATCH_SAMPLERS = 2;
const COLOUR_SAMPLER = 1;
/** The sun's shadow map, the environment map and one spare (measured: a counted 16 became 17 in a real shader), which every lit material of the scene samples. */
const SCENE_SAMPLERS = 3;

/** How many pictures a material samples (the unit count its own maps cost). */
export function textureUnits(material: Material): number {
  const fields: Record<string, unknown> = { ...material };
  return MAP_KEYS.filter((k) => !!fields[k]).length;
}

export type BatchLimits = {
  /** `renderer.capabilities.maxTextures`: 16 is the WebGL floor. */
  maxTextures: number;
  /** The most point light shadow maps a lit shader can sample (each costs a unit in every material). */
  pointShadows: number;
};

/** True when a batch of this material may carry a colour per instance (one more sampler in its shader): else each colour is its own batch. */
export function fitsInstanceColour(material: Material, limits: BatchLimits): boolean {
  return (
    textureUnits(material) +
      BATCH_SAMPLERS +
      COLOUR_SAMPLER +
      SCENE_SAMPLERS +
      limits.pointShadows <=
    limits.maxTextures
  );
}

const isStandard = (m: Material): m is MeshStandardMaterial =>
  'isMeshStandardMaterial' in m && m.isMeshStandardMaterial === true;

/**
 * True when a mesh with this material and geometry can join a batch: an opaque standard or physical material that still fits in the texture units once the batch
 * samplers are added, no transmission (it needs its own render pass), a plain indexed geometry. A material that is see-through, double sided and sorted, or that
 * a copy paints with its own clone (tint, skin, glow) stays a mesh.
 */
export function batchable(
  material: Material | Material[] | undefined,
  geometry: BufferGeometry | undefined,
  limits: BatchLimits,
): material is Material {
  if (!material || Array.isArray(material) || !geometry) return false;
  if (!isStandard(material) || material.transparent || material.alphaTest > 0) return false;
  if ('transmission' in material && (material.transmission as number) > 0) return false;
  if (material.userData.noBatch === true) return false;
  if (geometry.morphAttributes.position) return false; // (a box's six face groups all share the one material: a batch draws the whole index range)
  const used = textureUnits(material) + BATCH_SAMPLERS + SCENE_SAMPLERS + limits.pointShadows;
  return used <= limits.maxTextures;
}

/** Geometries that can share a `BatchedMesh` have the same attributes (name, size, array type, normalisation) and are all indexed or all not. */
export function attributeSignature(geometry: BufferGeometry): string {
  const names = Object.keys(geometry.attributes).sort();
  return `${geometry.index ? 'i' : 'n'}|${names
    .map((n) => {
      const a = geometry.attributes[n];
      return `${n}:${a.itemSize}:${a.array.constructor.name}:${a.normalized ? 1 : 0}`;
    })
    .join(',')}`;
}

/** The numbers and flags of a material that change how it looks apart from its colour. */
const LOOK_KEYS = [
  'roughness',
  'metalness',
  'envMapIntensity',
  'emissiveIntensity',
  'opacity',
  'side',
  'flatShading',
  'vertexColors',
  'toneMapped',
  'fog',
  'clearcoat',
  'clearcoatRoughness',
  'sheen',
  'sheenRoughness',
  'ior',
  'specularIntensity',
  'reflectivity',
  'iridescence',
  'anisotropy',
  'bumpScale',
  'aoMapIntensity',
] as const;

/**
 * What two materials must share to be one batch whose instances differ only by colour: the same kind, the same pictures, the same numbers (roughness, metalness,
 * emissive, ...) and the same procedural mapping (`userData.pbrTile`). Their `color` is NOT part of it: every instance carries its own (`BatchedMesh.setColorAt`
 * multiplies it into the material's colour), so a hundred paints of one wood are one batch, not a hundred.
 */
export function lookSignature(material: Material, withColour = false): string {
  const fields: Record<string, unknown> = { ...material };
  const parts: string[] = [material.type];
  for (const k of LOOK_KEYS) if (fields[k] !== undefined) parts.push(`${k}=${String(fields[k])}`);
  for (const k of MAP_KEYS) {
    const t = fields[k];
    if (t && typeof t === 'object' && 'uuid' in t) parts.push(`${k}=${String(t.uuid)}`);
  }
  const emissive = fields.emissive;
  if (
    emissive &&
    typeof emissive === 'object' &&
    'getHex' in emissive &&
    typeof emissive.getHex === 'function'
  )
    parts.push(`emissive=${String(emissive.getHex())}`);
  if (
    withColour &&
    'color' in material &&
    material.color &&
    typeof material.color === 'object' &&
    'getHex' in material.color &&
    typeof material.color.getHex === 'function'
  )
    parts.push(`color=${String(material.color.getHex())}`);
  const { pbrTile, pbrWorld } = material.userData as { pbrTile?: number; pbrWorld?: number };
  if (pbrTile !== undefined) parts.push(`tile=${pbrTile}/${pbrWorld ?? 0}`);
  return parts.join(';');
}

/** One batch per material look, per shadow behaviour and per attribute layout. */
export const batchKey = (
  material: Material,
  geometry: BufferGeometry,
  castShadow: boolean,
  receiveShadow: boolean,
  instanceColour = true,
): string =>
  `${lookSignature(material, !instanceColour)}|${castShadow ? 'c' : '-'}${receiveShadow ? 'r' : '-'}|${attributeSignature(geometry)}`;

/**
 * May the pieces of a placed item be batch members? Not when somebody picks the item with the pointer (the live view's items that do something on a tap carry
 * handlers, and a batch is no pointer target), nor a height adjustable desk, a piece riding one, or a rack (their parts move on their own). The editing views pick
 * analytically (no raycast), so there every item may batch.
 */
export const canBatchItem = (s: {
  edit: boolean;
  interactive: boolean;
  desk: boolean;
  rides: boolean;
  rack: boolean;
}): boolean => !s.desk && !s.rides && !s.rack && (s.edit || !s.interactive);
