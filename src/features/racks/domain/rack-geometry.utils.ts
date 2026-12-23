// Rack geometry: rack units to metres and a piece of equipment's pose in its rack. Pure. Item frame: footprint centre 0, front +z, y above the rack's own floor.
import { CATALOG, type Def } from '@/features/catalog/domain/catalog.utils';
import type { Item } from '@/features/plans/domain/plan.model';
import {
  MINI_RAIL_M,
  RAIL_OPENING_M,
  U_GAP_M,
  U_M,
  type GearSpec,
  type Mount,
  type RackSpec,
} from './rack.model';

const DEG = Math.PI / 180;
// symmetric rounding (a left half and a right half must mirror exactly)
const r4 = (n: number) => Math.sign(n) * (Math.round(Math.abs(n) * 10000) / 10000);

export const rackDefOf = (kind: string): (Def & { rack: RackSpec }) | undefined => {
  const d = CATALOG[kind];
  return d?.rack ? (d as Def & { rack: RackSpec }) : undefined;
};
export const gearDefOf = (kind: string): (Def & { gear: GearSpec }) | undefined => {
  const d = CATALOG[kind];
  return d?.gear ? (d as Def & { gear: GearSpec }) : undefined;
};
export const isRackItem = (it: Item): boolean => !!CATALOG[it.kind]?.rack;
export const isMounted = (it: Pick<Item, 'mount'>): boolean => !!it.mount;

/** Height of a piece `u` rack units tall: a hair under the U so neighbours never touch. */
export const gearHeight = (u: number): number => Math.round((u * U_M - U_GAP_M) * 100000) / 100000;

/** Height above the rack's floor of the bottom of row `u` (1 = bottom). */
export const uBottom = (spec: Pick<RackSpec, 'base'>, u: number): number =>
  spec.base + (u - 1) * U_M;
/** The row (1 based, may be outside 1..u) a height above the rack's floor falls in. */
export const uAtHeight = (spec: Pick<RackSpec, 'base'>, y: number): number =>
  Math.floor((y - spec.base) / U_M) + 1;

/** Width of a half row (seen from the face: slot 0 left, slot 1 right). */
export const HALF_W = RAIL_OPENING_M / 2;

/** A row's columns: bit 1 = left half, bit 2 = right half. A full piece takes both. */
export type ColMask = 1 | 2 | 3;

export function maskOf(gear: GearSpec, mount: Pick<Mount, 'slot'>): ColMask {
  if (gear.width !== 'half') return 3;
  return mount.slot === 1 ? 2 : 1;
}

/** Where a piece sits in its rack frame (centre x, centre z, y of its bottom, extra turn in degrees: a rear piece faces backwards). */
export type LocalPose = { x: number; y: number; z: number; rot: 0 | 180 };

export function localPose(rack: RackSpec, def: Def & { gear: GearSpec }, mount: Mount): LocalPose {
  const rear = mount.face === 'rear';
  const zFront = rack.front - def.d / 2;
  const zRear = rack.front - rack.depth + def.d / 2;
  if (def.gear.u === 0) {
    // a vertical PDU stands beside the rails at the rear, its length centred on the frame
    const rail = rack.width === '10' ? MINI_RAIL_M : RAIL_OPENING_M;
    const side = (mount.slot === 1 ? 1 : -1) * (rail / 2 + def.w / 2 + 0.01);
    const h = rack.u * U_M;
    return {
      x: r4(side),
      y: r4(rack.base + Math.max(0, (h - def.h) / 2)),
      z: r4(rack.front - rack.depth + def.d / 2 + 0.02),
      rot: 0,
    };
  }
  const x = def.gear.width === 'half' ? (mount.slot === 1 ? HALF_W / 2 : -HALF_W / 2) : 0;
  return {
    x: r4(rear ? -x : x), // seen from the back the left half is on the other side
    y: r4(uBottom(rack, mount.u) + U_GAP_M / 2),
    z: r4(rear ? zRear : zFront),
    rot: rear ? 180 : 0,
  };
}

/** The pose of a mounted piece in the plan: x, y, rot, elev, derived from its rack item. */
export function worldPose(
  rackItem: Item,
  local: LocalPose,
): Pick<Item, 'x' | 'y' | 'rot' | 'elev'> {
  const c = Math.cos(rackItem.rot * DEG);
  const s = Math.sin(rackItem.rot * DEG);
  const elev = r4((rackItem.elev ?? 0) + local.y);
  return {
    x: r4(rackItem.x + local.x * c - local.z * s),
    y: r4(rackItem.y + local.x * s + local.z * c),
    rot: (((rackItem.rot + local.rot) % 360) + 360) % 360,
    ...(elev ? { elev } : { elev: undefined }),
  };
}

/** What can sit in a rack of this width (a 19 inch piece needs a 19 inch rack; a 10 inch one goes in either, centred with ears on a 19 inch one; halves only on 19 inch rows). */
export function widthFits(rackWidth: RackSpec['width'], gearWidth: GearSpec['width']): boolean {
  if (gearWidth === '19') return rackWidth === '19';
  if (gearWidth === 'half') return rackWidth === '19';
  return true;
}
