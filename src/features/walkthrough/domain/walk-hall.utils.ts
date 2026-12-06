// The ways out of the building's shared corridor, for the walker. Pure: src/features/walkthrough/domain/walk-collide.utils.ts puts them in the world, the lift ride
// (src/features/walkthrough/presentation/walk-hall-ride.tsx) uses the lift geometry and the arrival spots, the scene draws the doors from the same corridor layout.
//
// Two exits. The stairwell door at one end of the corridor opens (it swings as the walker comes near) onto a landing and a short stair down to the ground, drawn like the front steps
// and walked like them (a ramp, level over the landing); the stair is there whenever it is drawn, and a door held shut is solid at the top of it, as is one with a wall or room outside
// it (then there is no stair). The lift takes a walker from the corridor to the street and back: doors slide open, the walker steps in, the doors close, the car rides, and the doors
// open at the other end.
import type { Ramp } from './walk-collide.utils';
import {
  HALL_WALL,
  STAIR_DOOR_W,
  hallwayToPlan,
  type Hallway,
} from '@/features/plans/domain/hallway.utils';
import { liftRuns, stairDoorPasses } from '@/features/plans/domain/hallway-look.utils';

/** Does a walker pass through the stairwell door: it is not held shut and the room outside it is free. */
export const stairExitOpen = (h: Hallway): boolean => stairDoorPasses(h.look) && h.exit.clear;

/** The ramp reaches this far into the corridor, so a walker stepping through the doorway is on it before the floor of the corridor ends. */
const INTO_HALL = 0.05;

/**
 * The stair down from the stairwell door as a ramp on the ground storey, or null (the flat is not raised, or a wall or room outside the door leaves no stair). It runs from the foot of
 * the stair, over the thickness of the end wall, to just inside the corridor. As drawn, the landing at the door and the doorway are level; the floor climbs over the treads only. The
 * stair is wider than the door (a gate): the walker is guided into the doorway as they climb. A door held shut leaves the stair walkable and the wall closed (hallWallSegs).
 */
export function hallExitRamp(h: Hallway, groundId: string): Ramp | null {
  const st = h.exit.stairs;
  const run = st?.blocks.at(-1)?.s1;
  if (!st || !run || !h.exit.clear) return null;
  const len = run + HALL_WALL + INTO_HALL;
  const s = h.stairEnd;
  const xe = s === 1 ? h.x1 : h.x0;
  const c = hallwayToPlan(h, xe + s * (len / 2 - INTO_HALL), h.face + h.depth / 2);
  return {
    id: 'hall-exit',
    cx: c.x,
    cy: c.y,
    ux: -st.nx,
    uy: -st.ny,
    len,
    wid: st.width,
    lower: { level: groundId, y: 0 },
    upper: { level: groundId, y: h.elevation },
    landing: (st.blocks[0]?.s1 ?? 0) + HALL_WALL + INTO_HALL,
    gate: { clear: STAIR_DOOR_W, back: INTO_HALL },
  };
}

/** A wall as a line in plan metres. */
export type PlanSeg = { ax: number; ay: number; bx: number; by: number };

/** The corridor's walls a walker meets: the far wall, the end wall without the stairwell door, and the stairwell end wall, which has a gap where the door is (the whole wall when the door is shut or blocked). The fourth side is the flat's own wall. */
export function hallWallSegs(h: Hallway): PlanSeg[] {
  const zf = h.face + h.depth;
  const line = (x0: number, z0: number, x1: number, z1: number): PlanSeg => {
    const [a, b] = [hallwayToPlan(h, x0, z0), hallwayToPlan(h, x1, z1)];
    return { ax: a.x, ay: a.y, bx: b.x, by: b.y };
  };
  const [stairX, otherX] = h.stairEnd === 1 ? [h.x1, h.x0] : [h.x0, h.x1];
  const zc = h.face + h.depth / 2;
  const stairWall = stairExitOpen(h)
    ? [
        line(stairX, h.face, stairX, zc - STAIR_DOOR_W / 2),
        line(stairX, zc + STAIR_DOOR_W / 2, stairX, zf),
      ]
    : [line(stairX, h.face, stairX, zf)];
  return [line(h.x0, zf, h.x1, zf), line(otherX, h.face, otherX, zf), ...stairWall];
}

/** The lift's door on the far wall, in plan metres: where it stands on the corridor face and on the outer face, which way each looks, and how wide the doors are. */
export type LiftGeo = {
  hall: { x: number; y: number };
  street: { x: number; y: number };
  /** unit vector pointing out of the building (from the corridor, through the far wall, to the street) */
  nx: number;
  ny: number;
  width: number;
  /** local x along the corridor and the local z of the corridor face of the far wall (for the trigger) */
  lx: number;
  zFace: number;
};

/** The lift of a corridor, or null when there is none, it is switched off or it is out of order. */
export function liftGeo(h: Hallway): LiftGeo | null {
  const f = h.features.find((x) => x.kind === 'lift');
  if (!f || !liftRuns(h.look)) return null;
  const zf = h.face + h.depth;
  return {
    hall: hallwayToPlan(h, f.x, zf),
    street: hallwayToPlan(h, f.x, zf + HALL_WALL),
    nx: h.nx,
    ny: h.ny,
    width: h.look.lift.width,
    lx: f.x,
    zFace: zf,
  };
}
