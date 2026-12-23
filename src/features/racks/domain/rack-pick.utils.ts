// Picking a piece of equipment in the 3D rig without raycasting any of its meshes: the tap is turned into a point on the rack's front or rear rail plane, and the piece is
// the one whose rows (U) and half of the row cover that point. Pure; the rack frame is the item frame (footprint centre 0, front +z, y above the rack's floor).
import { gearDefOf, localPose, maskOf, uAtHeight } from './rack-geometry.utils';
import type { RigGear } from './rack-rig-gear.utils';
import { MINI_RAIL_M, RAIL_OPENING_M, type RackSpec } from './rack.model';

export type PickFace = 'front' | 'rear';
type Pickable = Pick<RigGear, 'id' | 'kind' | 'mount'>;

/** How far past the faceplate edge of a vertical (0U) strip a tap still counts (m). */
const STRIP_SLACK = 0.01;

/** The half-row column a tap on `face` at rack-frame `x` falls in: bit 1 = left, 2 = right, as seen from that face. */
const columnOf = (face: PickFace, x: number): 1 | 2 => (x < 0 === (face === 'front') ? 1 : 2);

/**
 * The piece on `face` at the point (`x`, `y`) of that face's plane, in the rack frame, or null. A tall piece answers for every row it covers, a half-width piece for its
 * half only; a vertical PDU (0U) answers on the rear face where it stands beside the rails.
 */
export function deviceAtPoint(
  spec: RackSpec,
  gear: readonly Pickable[],
  face: PickFace,
  x: number,
  y: number,
): string | null {
  const half = (spec.width === '10' ? MINI_RAIL_M : RAIL_OPENING_M) / 2;
  const u = uAtHeight(spec, y);
  const col = columnOf(face, x);
  for (const g of gear) {
    const def = gearDefOf(g.kind);
    if (!def) continue;
    if (def.gear.u === 0) {
      if (face !== 'rear') continue;
      const pose = localPose(spec, def, g.mount);
      if (Math.abs(x - pose.x) <= def.w / 2 + STRIP_SLACK && y >= pose.y && y <= pose.y + def.h)
        return g.id;
      continue;
    }
    if ((g.mount.face ?? 'front') !== face || Math.abs(x) > half) continue;
    if (u < g.mount.u || u >= g.mount.u + def.gear.u) continue;
    if ((maskOf(def.gear, g.mount) & col) !== 0) return g.id;
  }
  return null;
}

/**
 * The piece a tap lands on, from the tap's ray in the rack frame. The ray meets the near rail plane first (the front plane for a ray heading backward), so a piece on
 * that face wins; where that face has nothing at the point the far plane is tried, so an empty U shows what is behind it. A ray parallel to the planes picks nothing.
 */
export function pickOnRay(
  spec: RackSpec,
  gear: readonly Pickable[],
  origin: readonly [number, number, number],
  dir: readonly [number, number, number],
): string | null {
  if (Math.abs(dir[2]) < 1e-6) return null;
  const planes: [PickFace, number][] = [
    ['front', spec.front],
    ['rear', spec.front - spec.depth],
  ];
  if (dir[2] > 0) planes.reverse(); // looking from behind: the rear plane is the near one
  for (const [face, z] of planes) {
    const t = (z - origin[2]) / dir[2];
    if (t < 0) continue;
    const id = deviceAtPoint(spec, gear, face, origin[0] + dir[0] * t, origin[1] + dir[1] * t);
    if (id) return id;
  }
  return null;
}
