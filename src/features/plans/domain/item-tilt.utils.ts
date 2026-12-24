// Pitch and roll of a placed piece, on top of its yaw (`Item.rot`). Pure: the 3D mesh, the pick boxes, the selection box, perch and desk carry all read these functions, so
// the rules below live in one place. Docs: docs/plan-editor.md, section "Rotate on three axes".
//
// Order and pivot: the piece is first turned about the vertical axis by `rot` (as always), then pitched about its own x axis (`rx`) and last rolled about its own z axis
// (`rz`): three's Euler order 'YXZ'. The pivot is the base centre of the piece (the middle of its footprint at its `elev`), so a lamp tips over on its foot. Pitch is
// positive when the top tips toward the front (+z of the piece), roll is positive when the top tips to the right (+x). Angles are degrees in [-180, 180).
// Never sink: the lowest corner of the tilted box is never lower than the base plane (the floor, or the surface the piece stands on): `tiltLift` raises the piece by the
// difference, in the drawing only (the stored `elev` is untouched).
import { CATALOG, type Def } from '@/features/catalog/domain/catalog.utils';
import { hangsFromCeiling } from '@/features/catalog/domain/light-model-role.utils';
import { isMounted } from '@/features/racks/domain/rack-consumers.utils';
import type { Item, Plan } from './plan.model';

const DEG = Math.PI / 180;
/** Up to this many degrees a piece still counts as flat: it carries riders and things perch on it. Beyond it it has no flat top. */
export const FLAT_TILT = 2;
/** Angles are kept to this many decimals (0.01 degree). */
const KEEP = 100;

type Angles = { rx?: number; rz?: number };
type Dims = { w: number; d: number; h: number };
type Vec = [number, number, number];

/** An angle in degrees as a plain finite number in [-180, 180), to 0.01 degree; anything that is not a finite number is 0. */
export function normDeg(n: unknown): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 0;
  const v = Math.round((((((n + 180) % 360) + 360) % 360) - 180) * KEEP) / KEEP;
  return v === 180 ? -180 : v + 0; // + 0 turns -0 into 0
}

/** The tilt of a piece as stored: pitch and roll in degrees, 0 when absent. */
export const tiltOf = (it: Angles): { rx: number; rz: number } => ({
  rx: it.rx ?? 0,
  rz: it.rz ?? 0,
});

/** Does the piece have any pitch or roll at all? */
export const hasTilt = (it: Angles): boolean => !!it.rx || !!it.rz;

/** Is the piece tilted enough to have lost its flat top (more than FLAT_TILT degrees of pitch or roll)? It carries no riders and nothing perches on it. */
export const isTilted = (it: Angles): boolean =>
  Math.abs(it.rx ?? 0) > FLAT_TILT || Math.abs(it.rz ?? 0) > FLAT_TILT;

/**
 * Whether a piece can be tilted. These keep yaw only: pieces hung on a wall (`wall`), stairs, pillars, ceiling fixtures (kind names with "ceiling"), racks and the equipment
 * mounted in them (placed by the rack), height adjustable desks (their legs and riders are driven by the desk height), robot vacuums (they drive over the floor) and animals (they walk).
 */
export function canTilt(
  def: Def | undefined,
  it: { kind: string; mount?: Item['mount'] },
): boolean {
  if (!def) return false;
  return !(
    def.wall ||
    def.stair ||
    def.pillar ||
    def.lift ||
    def.rack ||
    def.critter ||
    isMounted(it as Item) ||
    hangsFromCeiling(it.kind, def) ||
    /robot_vacuum/.test(it.kind)
  );
}

/** Rotation of a tilt as a 3x3 matrix applied to a point: roll about z (by -rz, so positive tips right), then pitch about x. Yaw is not part of it. */
function tilted(p: Vec, rx: number, rz: number): Vec {
  const a = rx * DEG;
  const b = -rz * DEG;
  const [x, y, z] = p;
  const x1 = x * Math.cos(b) - y * Math.sin(b);
  const y1 = x * Math.sin(b) + y * Math.cos(b);
  return [x1, y1 * Math.cos(a) - z * Math.sin(a), y1 * Math.sin(a) + z * Math.cos(a)];
}

/** Corners of the piece's box relative to its pivot (base centre), turned by the tilt but not yaw. */
function corners(it: Dims & Angles): Vec[] {
  const out: Vec[] = [];
  for (const y of [0, it.h])
    for (const x of [-it.w / 2, it.w / 2])
      for (const z of [-it.d / 2, it.d / 2]) out.push(tilted([x, y, z], it.rx ?? 0, it.rz ?? 0));
  return out;
}

/** How far the piece is raised so its lowest corner rests on the base plane (m, 0 for an upright piece). One rule for the drawing and the pick boxes. */
export function tiltLift(it: Dims & Angles): number {
  if (!hasTilt(it)) return 0;
  const low = Math.min(...corners(it).map((c) => c[1]));
  return low < 0 ? Math.ceil(-low * 1e6) / 1e6 : 0; // rounded up to the micrometre: never a hair under
}

/**
 * The axis aligned box (in the piece's yaw frame, relative to the pivot, with the lift included) that holds the tilted piece: where it can be picked and how tall it stands.
 * `x0..x1` runs along the piece's own x, `z0..z1` along its own z, `y0..y1` up from the base plane.
 */
export function tiltBounds(it: Dims & Angles): {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
} {
  const lift = tiltLift(it);
  const c = corners(it);
  const range = (i: 0 | 1 | 2, add: number) => [
    Math.min(...c.map((p) => p[i])) + add,
    Math.max(...c.map((p) => p[i])) + add,
  ];
  const [x0, x1] = range(0, 0);
  const [y0, y1] = range(1, lift);
  const [z0, z1] = range(2, 0);
  return { x0, x1, y0, y1, z0, z1 };
}

/** The pose of a piece's root group: Euler angles (radians, order 'YXZ') and the world offset (metres) added to its floor position. */
export type TiltPose = { rotation: [number, number, number, 'YXZ']; offset: Vec };

/**
 * What the one place that draws a piece (src/app/_shell/item-mesh.tsx) needs: the Euler angles (radians, order 'YXZ') of its root group and the offset (world metres) to add
 * to its floor position, so the piece turns about its base centre and not about the floor under it, and sits on the lift. An untilted piece has the plain yaw and a zero offset.
 */
export function tiltPose(it: Dims & Angles & { rot: number; elev?: number }): TiltPose {
  const yaw = -it.rot * DEG;
  if (!hasTilt(it)) return { rotation: [0, yaw, 0, 'YXZ'], offset: [0, 0, 0] };
  const pivot: Vec = [0, it.elev ?? 0, 0];
  const t = tilted(pivot, it.rx ?? 0, it.rz ?? 0);
  const v: Vec = [pivot[0] - t[0], pivot[1] - t[1] + tiltLift(it), pivot[2] - t[2]]; // in the yaw frame
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return {
    rotation: [(it.rx ?? 0) * DEG, yaw, -(it.rz ?? 0) * DEG, 'YXZ'],
    offset: [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c],
  };
}

/** The piece with its pitch and roll made valid (finite, in [-180, 180), 0 dropped) and removed when its kind cannot tilt. A kind this build does not know keeps its angles. The same object when nothing needs fixing. */
function cleanItem(it: Item): Item {
  if (it.rx === undefined && it.rz === undefined) return it;
  const def = CATALOG[it.kind];
  const keep = !def || canTilt(def, it);
  const rx = keep ? normDeg(it.rx) : 0;
  const rz = keep ? normDeg(it.rz) : 0;
  if (it.rx === (rx || undefined) && it.rz === (rz || undefined)) return it;
  const { rx: _rx, rz: _rz, ...rest } = it;
  return { ...rest, ...(rx ? { rx } : {}), ...(rz ? { rz } : {}) };
}

/** The plan with every item's tilt made valid: the same object when nothing needs fixing (nearly always), so a plan without tilts is untouched. */
export function withItemTilts(plan: Plan): Plan {
  if (!plan.items.some((i) => i.rx !== undefined || i.rz !== undefined)) return plan;
  const items = plan.items.map(cleanItem);
  return items.every((it, i) => it === plan.items[i]) ? plan : { ...plan, items };
}
