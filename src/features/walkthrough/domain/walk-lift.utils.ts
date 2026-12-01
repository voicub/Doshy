// The lift ride's ground rules for the walker: when they are pressing into the lift door, and where the lift sets them down. Pure; the geometry is walk-hall.utils.ts.
import { WALK_RADIUS, nearestFree, standAt, type WalkWorld } from './walk-collide.utils';
import { HALL_WALL, planToHallway, type Hallway } from '@/features/plans/domain/hallway.utils';
import type { LiftGeo } from './walk-hall.utils';
import { yawToward } from './walk-move.utils';

/** How far past the door plane the lift looks for a walker pressing into it: the radius they stop at plus this. */
const PRESS = 0.14;
/** The spot a walker arrives at, this far from the lift door. */
const ARRIVE = 0.95;
/** Free wall beside the doors that still counts as pressing into them. */
const SIDE_SLACK = 0.05;

export type LiftSide = 'hall' | 'street';

/** Is a walker at (x, y) pressing into the lift door from the corridor or from the street (close to the doors and in front of them, whichever way they look). */
export function liftSide(h: Hallway, g: LiftGeo, x: number, y: number): LiftSide | null {
  const p = planToHallway(h, x, y);
  if (Math.abs(p.x - g.lx) > g.width / 2 + SIDE_SLACK) return null;
  const reach = WALK_RADIUS + PRESS;
  if (p.z < g.zFace && p.z >= g.zFace - reach) return 'hall';
  if (p.z > g.zFace + HALL_WALL && p.z <= g.zFace + HALL_WALL + reach) return 'street';
  return null;
}

/** A spot to set a walker down: plan position, storey, floor height and the way they face. */
export type LiftArrival = { x: number; y: number; level: string; h: number; yaw: number };

/** Where the lift sets a walker down: in the corridor facing the flat's wall, or on the street facing away from the facade. Null when there is nowhere to stand. */
export function liftArrival(world: WalkWorld, g: LiftGeo, to: LiftSide): LiftArrival | null {
  const level = world.ground;
  if (!level) return null;
  const dir = to === 'hall' ? { x: -g.nx, y: -g.ny } : { x: g.nx, y: g.ny };
  const base = to === 'hall' ? g.hall : g.street;
  const spot = nearestFree(world, level, base.x + dir.x * ARRIVE, base.y + dir.y * ARRIVE, 3);
  const at = spot && standAt(world, level, spot.x, spot.y);
  if (!at) return null;
  return {
    x: at.x,
    y: at.y,
    level,
    h: at.h,
    yaw: yawToward({ x: 0, y: 0 }, dir),
  };
}
