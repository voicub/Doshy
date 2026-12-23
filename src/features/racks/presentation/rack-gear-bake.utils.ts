// Builds the merged meshes of a rack's equipment from its merge plan (src/features/racks/domain/rack-rig-merge.utils.ts): every part of a group is moved to its place in the
// rack frame (the piece's pose, then the part's own placement) and the lot becomes ONE BufferGeometry. The parts' own geometries are the catalog's cached ones
// (partGeometry) and are only cloned, never touched. Materials are shared by every rack: one per look.
import {
  type BufferGeometry,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gearDefOf, type LocalPose } from '@/features/racks/domain/rack-geometry.utils';
import type { MergeGroup, PartLook, Spinner } from '@/features/racks/domain/rack-rig-merge.utils';
import type { RigGear } from '@/features/racks/domain/rack-rig-gear.utils';
import { placementMatrix, placementOf } from '@/features/catalog/domain/part-bake.utils';
import { partGeometry } from '@/features/catalog/domain/part-geometry.utils';
import type { Part } from '@/features/catalog/domain/catalog.utils';
import { GLASS_OPACITY } from '@/features/catalog/domain/part-materials.utils';

/** Share of its own colour a rack piece glows with (see rigMaterial). */
const SELF_LIGHT = 0.45;

const DEG = Math.PI / 180;
const Y = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);
/** Rounded edges cost triangles on every part of every piece: one rounding segment is all a faceplate shows. */
const MAX_BEVEL = 1;
const MAX_MATERIALS = 128;

/** The matrix that takes a piece's own frame (footprint centre, bottom on y = 0, faceplate toward +z) to the rack frame. */
export const poseMatrix = (p: LocalPose): Matrix4 =>
  new Matrix4().compose(
    new Vector3(p.x, p.y, p.z),
    new Quaternion().setFromAxisAngle(Y, p.rot * DEG),
    ONE,
  );

/** One geometry from already placed ones (rounded boxes are unindexed, boxes and cylinders are indexed: a merge needs all or none). Disposes the inputs. */
function mergePlaced(placed: BufferGeometry[]): BufferGeometry | null {
  if (!placed.length) return null;
  const flat = placed.some((g) => !g.index)
    ? placed.map((g) => (g.index ? g.toNonIndexed() : g))
    : placed;
  const merged = mergeGeometries(flat);
  for (const g of placed) g.dispose();
  if (flat !== placed) for (const g of flat) g.dispose();
  return merged;
}

const bevelOf = (segments: 0 | 1 | 2 | 3): 0 | 1 => Math.min(segments, MAX_BEVEL) as 0 | 1;

/** One merged geometry for a group (null when nothing in it could be built). Caller owns it and disposes it. */
export function bakeGroup(
  group: MergeGroup,
  gear: readonly RigGear[],
  poses: readonly (LocalPose | null)[],
  bevelSegments: 0 | 1 | 2 | 3,
): BufferGeometry | null {
  const placed: BufferGeometry[] = [];
  for (const { dev, part } of group.parts) {
    const pose = poses[dev];
    const p = gearDefOf(gear[dev].kind)?.parts[part];
    if (!pose || !p) continue;
    const matrix = poseMatrix(pose).multiply(placementMatrix(placementOf(p)));
    placed.push(partGeometry(p, bevelOf(bevelSegments), false, part).clone().applyMatrix4(matrix));
  }
  return mergePlaced(placed);
}

/** The blades of one fan as one geometry around its centre `at` (the pivot it turns about), in the piece's own frame. Caller owns it and disposes it. */
export function bakeSpinner(
  spinner: Spinner,
  parts: readonly Part[],
  bevelSegments: 0 | 1 | 2 | 3,
): BufferGeometry | null {
  const placed = spinner.parts.map((i) => {
    const p = parts[i];
    const pl = placementOf(p);
    const about = placementMatrix({
      ...pl,
      p: [p.p[0] - spinner.at[0], p.p[1] - spinner.at[1], p.p[2] - spinner.at[2]],
    });
    return partGeometry(p, bevelOf(bevelSegments), false, i).clone().applyMatrix4(about);
  });
  return mergePlaced(placed);
}

const materials = new Map<string, Material>();

/** The shared material of a look. Plain standard material: no maps, so a merged mesh unwraps nothing. */
export function rigMaterial(look: PartLook): Material {
  const key = `${look.glass ? 'g' : 'o'}|${look.color}|${look.rough}|${look.metal}`;
  const hit = materials.get(key);
  if (hit) return hit;
  const m = new MeshStandardMaterial({
    color: look.color,
    roughness: look.glass ? 0.05 : look.rough,
    metalness: look.glass ? 0.15 : look.metal,
    transparent: look.glass,
    opacity: look.glass ? GLASS_OPACITY : 1,
    depthWrite: !look.glass,
    // the inside of a cabinet is in its own shadow: a little self light keeps the faceplates readable (a metal part would be black without it)
    ...(look.glass ? {} : { emissive: look.color, emissiveIntensity: SELF_LIGHT }),
  });
  materials.set(key, m);
  if (materials.size > MAX_MATERIALS) {
    const oldest = materials.keys().next().value;
    if (oldest !== undefined) {
      materials.get(oldest)?.dispose();
      materials.delete(oldest);
    }
  }
  return m;
}

/** A part's centre in the rack frame and the yaw of its piece (a rear piece faces backwards): where a spinner's pivot group goes. */
export function partPlace(pose: LocalPose, p: readonly [number, number, number]) {
  const s = pose.rot === 180 ? -1 : 1;
  return {
    pos: [pose.x + s * p[0], pose.y + p[1], pose.z + s * p[2]] as [number, number, number],
    yaw: pose.rot * DEG,
  };
}
