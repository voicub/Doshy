// What the owner chose for the shared corridor of the "Building hallway" entrance (Building.hallway): bounded, complete, and the few pure rules the picture and the walk share.
// Nothing here knows about three.js or the walker; hallway.utils.ts lays the corridor out from the result and the scene draws it.
import { isRecord } from '@/core/utils/guards.utils';
import { clamp } from '@/core/utils/math-util.utils';
import type { HallDoorState, HallwayLook, Plan } from './plan.model';

export type HallFloor = NonNullable<HallwayLook['floor']>;
export type LiftFinish = NonNullable<NonNullable<HallwayLook['lift']>['finish']>;
export type LiftInterior = NonNullable<NonNullable<HallwayLook['lift']>['interior']>;
export type LiftSpeed = NonNullable<NonNullable<HallwayLook['lift']>['speed']>;
export type NeighbourMaterial = NonNullable<NonNullable<HallwayLook['neighbours']>['material']>;

export const HALL_FLOORS: readonly HallFloor[] = ['terrazzo', 'tile', 'wood', 'concrete', 'carpet'];
export const LIFT_FINISHES: readonly LiftFinish[] = ['steel', 'brass', 'black'];
export const LIFT_INTERIORS: readonly LiftInterior[] = ['steel', 'wood', 'mirror', 'white'];
export const LIFT_SPEEDS: readonly LiftSpeed[] = ['slow', 'normal', 'fast'];
export const NEIGHBOUR_MATERIALS: readonly NeighbourMaterial[] = ['painted', 'wood', 'steel'];
export const DOOR_STATES: readonly HallDoorState[] = ['auto', 'open', 'closed'];
export const LIFT_AT: readonly NonNullable<NonNullable<HallwayLook['lift']>['at']>[] = [
  'near',
  'middle',
  'far',
];
export const STAIR_ENDS: readonly NonNullable<NonNullable<HallwayLook['stairDoor']>['end']>[] = [
  'auto',
  'left',
  'right',
];

/** Corridor length (m) the layout aims for, and its clear width. The 7 m and 1.8 m a corridor always had are the defaults. */
export const HALL_LEN_MIN = 3.2;
export const HALL_LEN_MAX = 12;
export const HALL_LEN_DEFAULT = 7;
export const HALL_W_MIN = 1.4;
export const HALL_W_MAX = 3;
export const HALL_W_DEFAULT = 1.8;
export const NEIGHBOURS_MAX = 6;
export const NEIGHBOUR_FIRST_DEFAULT = 4;
export const LIFT_W_MIN = 0.8;
export const LIFT_W_MAX = 1.4;
export const LIFT_W_DEFAULT = 1.02;
export const FLAT_NUMBER_DEFAULT = '5';
/** Seconds a lift door takes to slide at normal speed, and the multiplier of the other two speeds. */
export const SPEED_FACTOR: Record<LiftSpeed, number> = { slow: 0.6, normal: 1, fast: 1.8 };

/** The lift's door leaf by finish, and what shows behind the open doors by interior: colour, metalness and roughness (drawn in the corridor and inside the car of a ride). */
export const LIFT_LEAF = {
  steel: { color: '#b7bcc2', metal: 0.75, rough: 0.32 },
  brass: { color: '#b89b57', metal: 0.8, rough: 0.35 },
  black: { color: '#25272c', metal: 0.6, rough: 0.4 },
} as const;
export const LIFT_CAR = {
  steel: { color: '#b4bac1', metal: 0.2, rough: 0.5 },
  wood: { color: '#8a5a36', metal: 0, rough: 0.6 },
  mirror: { color: '#d6e6ec', metal: 0.3, rough: 0.2 },
  white: { color: '#eeeeea', metal: 0, rough: 0.7 },
} as const;

export const WALL_COLOR_DEFAULT = '#ece7dc';
export const LIGHT_COLOR_DEFAULT = '#fff0d0';
export const STAIR_DOOR_COLOR_DEFAULT = '#79828c';

/** Neighbour doors default to the three colours the corridor always had, in turn (null = that palette). */
export type HallLook = {
  length: number;
  width: number;
  wallColor: string;
  floor: HallFloor;
  lightColor: string;
  windows: boolean;
  extinguisher: boolean;
  mailboxes: boolean;
  flat: { number: string; mat: boolean };
  neighbours: {
    count: number;
    first: number;
    color: string | null;
    material: NeighbourMaterial;
    mats: 'one' | 'all' | 'none';
  };
  stairDoor: {
    end: 'auto' | 'left' | 'right';
    color: string;
    glass: boolean;
    exitSign: boolean;
    state: HallDoorState;
    entity: string | null;
  };
  lift: {
    on: boolean;
    at: 'near' | 'middle' | 'far';
    finish: LiftFinish;
    interior: LiftInterior;
    width: number;
    indicator: boolean;
    button: boolean;
    state: HallDoorState;
    speed: LiftSpeed;
    entity: string | null;
  };
};

const HEX = /^#[0-9a-f]{6}$/i;
const ENTITY = /^[a-z0-9_]+\.[a-z0-9_]+$/;
const PLATE = /^[0-9A-Za-z][0-9A-Za-z\-/ ]{0,3}$/;

const num = (v: unknown, lo: number, hi: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fallback;
const pick = <T extends string>(v: unknown, all: readonly T[], fallback: T): T =>
  typeof v === 'string' && (all as readonly string[]).includes(v) ? (v as T) : fallback;
const flag = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
const colour = (v: unknown, fallback: string): string =>
  typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : fallback;
const entity = (v: unknown): string | null =>
  typeof v === 'string' && v.length <= 120 && ENTITY.test(v) ? v : null;
const rec = (v: unknown): Record<string, unknown> => (isRecord(v) ? v : {});
const round = (v: number, step: number) => Number((Math.round(v / step) * step).toFixed(3));

/** A complete, in-range look from whatever was saved: every absent or damaged field falls back to what the corridor always had. */
export function normalizeHallLook(raw: unknown): HallLook {
  const r = rec(raw);
  const flat = rec(r.flat);
  const nb = rec(r.neighbours);
  const sd = rec(r.stairDoor);
  const lf = rec(r.lift);
  const plate = typeof flat.number === 'string' ? flat.number.trim() : '';
  return {
    length: round(num(r.length, HALL_LEN_MIN, HALL_LEN_MAX, HALL_LEN_DEFAULT), 0.1),
    width: round(num(r.width, HALL_W_MIN, HALL_W_MAX, HALL_W_DEFAULT), 0.05),
    wallColor: colour(r.wallColor, WALL_COLOR_DEFAULT),
    floor: pick(r.floor, HALL_FLOORS, 'terrazzo'),
    lightColor: colour(r.lightColor, LIGHT_COLOR_DEFAULT),
    windows: flag(r.windows, true),
    extinguisher: flag(r.extinguisher, true),
    mailboxes: flag(r.mailboxes, true),
    flat: { number: PLATE.test(plate) ? plate : FLAT_NUMBER_DEFAULT, mat: flag(flat.mat, false) },
    neighbours: {
      count: Math.round(num(nb.count, 0, NEIGHBOURS_MAX, 3)),
      first: Math.round(num(nb.first, 1, 999, NEIGHBOUR_FIRST_DEFAULT)),
      color: typeof nb.color === 'string' && HEX.test(nb.color) ? nb.color.toLowerCase() : null,
      material: pick(nb.material, NEIGHBOUR_MATERIALS, 'painted'),
      mats: nb.mats === true ? 'all' : nb.mats === false ? 'none' : 'one',
    },
    stairDoor: {
      end: pick(sd.end, STAIR_ENDS, 'auto'),
      color: colour(sd.color, STAIR_DOOR_COLOR_DEFAULT),
      glass: flag(sd.glass, true),
      exitSign: flag(sd.exitSign, true),
      state: pick(sd.state, DOOR_STATES, 'auto'),
      entity: entity(sd.entity),
    },
    lift: {
      on: flag(lf.on, true),
      at: pick(lf.at, LIFT_AT, 'near'),
      finish: pick(lf.finish, LIFT_FINISHES, 'steel'),
      interior: pick(lf.interior, LIFT_INTERIORS, 'steel'),
      width: round(num(lf.width, LIFT_W_MIN, LIFT_W_MAX, LIFT_W_DEFAULT), 0.02),
      indicator: flag(lf.indicator, true),
      button: flag(lf.button, true),
      state: pick(lf.state, DOOR_STATES, 'auto'),
      speed: pick(lf.speed, LIFT_SPEEDS, 'normal'),
      entity: entity(lf.entity),
    },
  };
}

/** The corridor look of a plan (complete and bounded). */
export const hallLookOf = (plan: Pick<Plan, 'building'>): HallLook =>
  normalizeHallLook(plan.building?.hallway);

/**
 * How far a door of the corridor is open, 0 to 1, as it should be drawn right now. A real entity that reads open or closed wins over the owner's setting; otherwise
 * `open` holds it open, `closed` shuts it, and `auto` opens it for a walker standing near.
 */
export function doorTarget(state: HallDoorState, bound: boolean | undefined, near: boolean): 0 | 1 {
  if (bound !== undefined) return bound ? 1 : near && state === 'auto' ? 1 : 0;
  if (state === 'open') return 1;
  if (state === 'closed') return 0;
  return near ? 1 : 0;
}

/** Does the stairwell door let a walker through: a door held shut (closed) is solid; open and auto are not. */
export const stairDoorPasses = (look: HallLook): boolean => look.stairDoor.state !== 'closed';

/** Does the lift take a walker: switched on and not out of order. */
export const liftRuns = (look: HallLook): boolean => look.lift.on && look.lift.state !== 'closed';

/** A patch of the saved look merged into it, dropping what equals the default so the plan stays small and an untouched corridor stays untouched. */
export function mergeHallLook(current: HallwayLook | undefined, patch: HallwayLook): HallwayLook {
  const cur = rec(current);
  const out: Record<string, unknown> = { ...cur };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete out[k];
    else if (isRecord(v) && isRecord(cur[k])) out[k] = { ...cur[k], ...v };
    else out[k] = v;
  }
  for (const [k, v] of Object.entries(out))
    if (isRecord(v)) {
      const kept = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined));
      if (Object.keys(kept).length) out[k] = kept;
      else delete out[k];
    }
  return out as HallwayLook;
}
