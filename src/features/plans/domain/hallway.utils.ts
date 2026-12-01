import { shellWalls } from '@/features/garden/domain/fences.utils';
import { WALL_T } from './geometry.utils';
import { onLevel } from './levels.utils';
import { entryOf } from '@/features/plan-editor/domain/plan-ops-levels.utils';
import { HALL_LEN_DEFAULT, HALL_W_DEFAULT, hallLookOf, type HallLook } from './hallway-look.utils';
import {
  entranceDoors,
  entranceStairs,
  stairBlocks,
  stairCount,
  stairHandrails,
  type EntranceDoor,
  type Rect,
  type StairSpec,
  TREAD,
  LANDING_D,
} from './stairs.utils';
import { hallFeatures, type HallFeature } from './hallway-features.utils';
import type { Plan, Pt } from './plan.model';

/** Clear width of the shared corridor, and the length it aims for (centred on the flat's door): the defaults of Building.hallway's `width` and `length`. */
export const HALL_W = HALL_W_DEFAULT;
export const HALL_LEN = HALL_LEN_DEFAULT;
/** Thickness of the corridor's own walls (far wall and the two end walls). */
export const HALL_WALL = 0.12;
const DOOR_CLEAR = 0.15; // room kept beside the flat's door on each side
const MIN_LEN = 3.2; // shortest corridor worth drawing
const GAP = 0.02;
const TOL = 0.03; // overlaps thinner than this are walls touching, not a collision
const CASING = 0.08; // free wall kept around an opening on the flat's wall

export { entryOf };

export type { HallFeature };

/** The way out at the stairwell end: a stair down to the ground at the foot of the end wall (none when the flat is not raised), and whether the room outside the wall is free for it. */
export type HallExit = { stairs: StairSpec | null; clear: boolean };

/**
 * The shared building corridor outside a flat's front door. Local frame: origin at the door centre on the wall's centre line, x along the
 * wall (plan direction (ny, -nx)), z straight out of the building (plan direction (nx, ny)), y up from the floor.
 */
export type Hallway = {
  openingId: string;
  wallId: string;
  /** door centre on the wall's centre line (plan m) and the unit normal pointing out of the building */
  x: number;
  y: number;
  nx: number;
  ny: number;
  /** half the flat wall's thickness: the corridor starts at its outer face */
  face: number;
  /** clear interior extent along local x, and the clear depth */
  x0: number;
  x1: number;
  depth: number;
  doorW: number;
  /** the end (+1 = x1, -1 = x0) with the stairwell door and the lift beside it */
  stairEnd: 1 | -1;
  /** height of the flat's floor above the ground */
  elevation: number;
  /** which face (0 = A, 1 = B) of the flat's wall looks out: the corridor's outer walls take its look */
  facade: 0 | 1;
  /** plan rectangle of the whole shell, walls included, from the flat's wall line out */
  shell: Rect;
  /** the clear interior as a plan polygon */
  outline: Pt[];
  /** stretches of the flat's wall free of the front door and other openings (local x ranges) */
  spans: [number, number][];
  features: HallFeature[];
  look: HallLook;
  /** The stairwell door's way out (see HallExit). */
  exit: HallExit;
};

/** Local (x along, z out) to plan metres. */
export const hallwayToPlan = (
  h: Pick<Hallway, 'x' | 'y' | 'nx' | 'ny'>,
  lx: number,
  lz: number,
): Pt => ({ x: h.x + h.ny * lx + h.nx * lz, y: h.y - h.nx * lx + h.ny * lz });

/** Plan metres to the corridor's local frame (x along, z out): the inverse of hallwayToPlan. */
export const planToHallway = (
  h: Pick<Hallway, 'x' | 'y' | 'nx' | 'ny'>,
  px: number,
  py: number,
): { x: number; z: number } => ({
  x: (px - h.x) * h.ny - (py - h.y) * h.nx,
  z: (px - h.x) * h.nx + (py - h.y) * h.ny,
});

type Box = { x0: number; x1: number; z0: number; z1: number };
/** Plan point to the door's frame: x along the wall, z out of the facade. */
type ToLocal = (p: Pt) => { x: number; z: number };

/** Everything else on the level that stands in the corridor's way: rooms and the other walls. */
function blockersOf(plan: Plan, d: EntranceDoor, loc: ToLocal): Box[] {
  const lvl = onLevel(plan, d.level.id);
  const blockers: Box[] = [];
  for (const r of lvl.rooms) {
    const p = [loc({ x: r.x, y: r.y }), loc({ x: r.x + r.w, y: r.y + r.h })];
    blockers.push({
      x0: Math.min(p[0].x, p[1].x),
      x1: Math.max(p[0].x, p[1].x),
      z0: Math.min(p[0].z, p[1].z),
      z1: Math.max(p[0].z, p[1].z),
    });
  }
  for (const w of shellWalls(lvl.walls)) {
    if (w.id === d.wall.id) continue;
    const t = (w.thickness ?? WALL_T) / 2;
    const p = [loc(w.a), loc(w.b)];
    blockers.push({
      x0: Math.min(p[0].x, p[1].x) - t,
      x1: Math.max(p[0].x, p[1].x) + t,
      z0: Math.min(p[0].z, p[1].z) - t,
      z1: Math.max(p[0].z, p[1].z) + t,
    });
  }
  return blockers;
}

/** The corridor's local x range: the facade's length, cut back by whatever stands beside it. Null when the door itself is blocked or too little is left. */
function corridorRange(
  plan: Plan,
  d: EntranceDoor,
  loc: ToLocal,
  face: number,
  zEnd: number,
  length: number,
): [number, number] | null {
  const half = d.opening.width / 2;
  const a = loc(d.wall.a).x;
  const b = loc(d.wall.b).x;
  let x0 = Math.max(-length / 2, Math.min(a, b) + HALL_WALL);
  let x1 = Math.min(length / 2, Math.max(a, b) - HALL_WALL);
  for (const k of blockersOf(plan, d, loc)) {
    if (k.z1 <= face + TOL || k.z0 >= zEnd - TOL) continue;
    if (k.x0 < half + DOOR_CLEAR && k.x1 > -half - DOOR_CLEAR) return null;
    if (k.x1 <= 0) x0 = Math.max(x0, k.x1 + HALL_WALL + GAP);
    else x1 = Math.min(x1, k.x0 - HALL_WALL - GAP);
  }
  if (x0 > -half - DOOR_CLEAR || x1 < half + DOOR_CLEAR || x1 - x0 < MIN_LEN) return null;
  return [x0, x1];
}

/** Clear width of the stairwell door (leaf plus frame) and the stair beside it. */
export const STAIR_DOOR_W = 1.0;
const STAIR_DOOR_SIDE = 0.25;

/**
 * The stair down from the stairwell door: a landing and treads outside the end wall, as long as the flat is raised, drawn like the front steps (src/features/plans/domain/stairs.utils.ts).
 * `clear` is false when a room or wall of the level stands in the way, so the door stays a dead end.
 */
function exitOf(plan: Plan, d: EntranceDoor, loc: ToLocal, h: Hallway): HallExit {
  const s = h.stairEnd;
  const count = stairCount(h.elevation);
  const run = count > 0 ? LANDING_D + (count - 1) * TREAD : LANDING_D;
  const width = STAIR_DOOR_W + STAIR_DOOR_SIDE * 2;
  const zc = h.face + h.depth / 2;
  const xe = s === 1 ? h.x1 : h.x0;
  const reach = [xe + s * HALL_WALL, xe + s * (HALL_WALL + run + 0.1)];
  const area = {
    x0: Math.min(reach[0], reach[1]),
    x1: Math.max(reach[0], reach[1]),
    z0: zc - width / 2,
    z1: zc + width / 2,
  };
  const clear = !blockersOf(plan, d, loc).some(
    (k) =>
      Math.min(k.x1, area.x1) - Math.max(k.x0, area.x0) > TOL &&
      Math.min(k.z1, area.z1) - Math.max(k.z0, area.z0) > TOL,
  );
  if (count <= 0) return { stairs: null, clear };
  const { blocks, riser } = stairBlocks(h.elevation, count);
  const { rails, posts } = stairHandrails(h.elevation, count, riser);
  const wallMid = hallwayToPlan(h, xe + (s * HALL_WALL) / 2, zc);
  return {
    clear,
    stairs: {
      openingId: `hall-exit:${h.openingId}`,
      x: wallMid.x,
      y: wallMid.y,
      nx: s * h.ny,
      ny: -s * h.nx,
      width,
      elevation: h.elevation,
      count,
      riser,
      blocks,
      rails,
      posts,
    },
  };
}

/** Free stretches of the flat's wall: the whole corridor length minus the front door and any other opening on that wall. */
function freeSpans(
  plan: Plan,
  d: EntranceDoor,
  loc: ToLocal,
  x0: number,
  x1: number,
): [number, number][] {
  const taken = plan.openings
    .filter((o) => o.wallId === d.wall.id)
    .map((o) => {
      const c = loc({
        x: d.wall.a.x + (d.wall.b.x - d.wall.a.x) * o.t,
        y: d.wall.a.y + (d.wall.b.y - d.wall.a.y) * o.t,
      }).x;
      return [c - o.width / 2 - CASING, c + o.width / 2 + CASING] as [number, number];
    })
    .sort((p, q) => p[0] - q[0]);
  const spans: [number, number][] = [];
  let at = x0;
  for (const [s, e] of taken) {
    if (s > at) spans.push([at, Math.min(s, x1)]);
    at = Math.max(at, e);
  }
  if (at < x1) spans.push([at, x1]);
  return spans;
}

/** A facade off the plan axes by less than this (a unit-normal component, about 1.1 degrees) still counts as straight: walls drawn by hand are rarely exact to the millimetre. */
const SLANT_TOL = 0.02;

const isSlanted = (d: EntranceDoor) => Math.min(Math.abs(d.nx), Math.abs(d.ny)) > SLANT_TOL;

function build(plan: Plan, d: EntranceDoor, look: HallLook): Hallway | null {
  if (isSlanted(d)) return null; // a slanted facade keeps its steps
  const n = { x: Math.round(d.nx), y: Math.round(d.ny) };
  const loc: ToLocal = (p) => ({
    x: (p.x - d.x) * n.y - (p.y - d.y) * n.x,
    z: (p.x - d.x) * n.x + (p.y - d.y) * n.y,
  });
  const face = (d.wall.thickness ?? WALL_T) / 2;
  const zEnd = face + look.width + HALL_WALL;
  const range = corridorRange(plan, d, loc, face, zEnd, look.length);
  if (!range) return null;
  const [x0, x1] = range;
  const spans = freeSpans(plan, d, loc, x0, x1);

  // the stairwell end: left or right as seen from the flat's door (local +x is the left hand of someone leaving the flat), else the shorter side: lift and stairwell go there, the neighbours get the longer stretch
  const stairEnd: 1 | -1 =
    look.stairDoor.end === 'left' ? 1 : look.stairDoor.end === 'right' ? -1 : x1 <= -x0 ? 1 : -1;
  const nWall = { x: d.wall.b.y - d.wall.a.y, y: -(d.wall.b.x - d.wall.a.x) }; // wall's left normal, unnormalised
  const h: Hallway = {
    openingId: d.opening.id,
    wallId: d.wall.id,
    x: d.x,
    y: d.y,
    nx: n.x,
    ny: n.y,
    face,
    x0,
    x1,
    depth: look.width,
    doorW: d.opening.width,
    stairEnd,
    elevation: d.level.elevation,
    facade: n.x * nWall.x + n.y * nWall.y > 0 ? 1 : 0,
    shell: { x: 0, y: 0, w: 0, h: 0 },
    outline: [],
    spans: spans.filter(([s, e]) => e - s > 0.05),
    features: [],
    look,
    exit: { stairs: null, clear: false },
  };
  h.features = hallFeatures(h, look);
  h.exit = exitOf(plan, d, loc, h);
  const toPlan = (lx: number, lz: number) => hallwayToPlan(h, lx, lz);
  const c = [toPlan(x0 - HALL_WALL, 0), toPlan(x1 + HALL_WALL, zEnd)];
  h.shell = {
    x: Math.min(c[0].x, c[1].x),
    y: Math.min(c[0].y, c[1].y),
    w: Math.abs(c[1].x - c[0].x),
    h: Math.abs(c[1].y - c[0].y),
  };
  h.outline = [
    toPlan(x0, face),
    toPlan(x1, face),
    toPlan(x1, face + h.depth),
    toPlan(x0, face + h.depth),
  ];
  return h;
}

const cache = new WeakMap<Plan, Hallway | null>();

/**
 * The shared corridor outside a flat's front door when the building's entrance is "Building hallway" (the default for an apartment): built outside the
 * narrowest exterior door with a sill at floor level on the lowest level. Null for the other entrances, with no exterior door, or when something stands in its way.
 */
export function hallwayOf(plan: Plan): Hallway | null {
  const hit = cache.get(plan);
  if (hit !== undefined) return hit;
  let h: Hallway | null = null;
  if (entryOf(plan.building) === 'hallway') {
    const door = [...entranceDoors(plan)].sort((p, q) => p.opening.width - q.opening.width)[0];
    h = door ? build(plan, door, hallLookOf(plan)) : null;
  }
  cache.set(plan, h);
  return h;
}

/** Why the "Building hallway" entrance draws no corridor, so the editor can say so instead of silently keeping the door's steps. Null when it is not the chosen entrance or the corridor exists. */
export type HallwayProblem = 'no-door' | 'slanted' | 'blocked';
export function hallwayProblem(plan: Plan): HallwayProblem | null {
  if (entryOf(plan.building) !== 'hallway' || hallwayOf(plan)) return null;
  const door = [...entranceDoors(plan)].sort((p, q) => p.opening.width - q.opening.width)[0];
  if (!door) return 'no-door';
  return isSlanted(door) ? 'slanted' : 'blocked';
}

/** Height of the stairwell door's opening in the end wall, and of its frame. */
export const STAIR_DOOR_H = 2.14;

/** A piece of an end wall: the stretch of its length from `z0` to `z1` (corridor frame, from the flat's wall out to the far wall) and of its height from `y0` to `y1`. */
export type WallPiece = { z0: number; z1: number; y0: number; y1: number };

/**
 * The pieces an end wall is built of, `wallH` tall: one whole wall, except at the stairwell door when the way out is free: there the wall has the doorway cut out (a piece each side of it and
 * one above it), so the open door shows the landing and the street, and a walker is seen going through it.
 */
export function endWallPieces(h: Hallway, s: 1 | -1, wallH: number): WallPiece[] {
  const zf = h.face + h.depth;
  if (s !== h.stairEnd || !h.exit.clear) return [{ z0: h.face, z1: zf, y0: 0, y1: wallH }];
  const zc = h.face + h.depth / 2;
  const [a, b] = [zc - STAIR_DOOR_W / 2, zc + STAIR_DOOR_W / 2];
  const pieces: WallPiece[] = [
    { z0: h.face, z1: a, y0: 0, y1: wallH },
    { z0: b, z1: zf, y0: 0, y1: wallH },
  ];
  if (wallH > STAIR_DOOR_H + 0.01) pieces.push({ z0: a, z1: b, y0: STAIR_DOOR_H, y1: wallH });
  return pieces;
}

/** Plan rectangle of the block that carries a raised corridor: the shell, inset like the flat's own plinth so the slab reads as a drip edge, and tucked under the flat's wall. */
export function hallwayPlinth(h: Hallway, inset: number): Rect {
  const c = [
    hallwayToPlan(h, h.x0 - HALL_WALL + inset, 0),
    hallwayToPlan(h, h.x1 + HALL_WALL - inset, h.face + h.depth + HALL_WALL - inset),
  ];
  return {
    x: Math.min(c[0].x, c[1].x),
    y: Math.min(c[0].y, c[1].y),
    w: Math.abs(c[1].x - c[0].x),
    h: Math.abs(c[1].y - c[0].y),
  };
}

/** The entrance steps to draw: all of them for "stairs", none for "door", and for "hallway" every door but the one the corridor opens from (a blocked corridor leaves its door its steps). */
export function entrySteps(plan: Plan): StairSpec[] {
  const mode = entryOf(plan.building);
  if (mode === 'door') return [];
  const hall = hallwayOf(plan);
  return entranceStairs(plan).filter((s) => s.openingId !== hall?.openingId);
}
