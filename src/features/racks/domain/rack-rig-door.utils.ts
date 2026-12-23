// The doors of a rack in 3D: where each one is and which way it swings (`doorLayout`), the boxes of its frame (`doorBoxes`), the angle a contact sensor and the view pick
// (`doorTarget`) and the critically damped easing that carries the door there (`swingStep`). Transforms only: the door is a group turned about its hinge. Pure.
import { doorAngle, type DoorState } from './rack-door.utils';
import { U_M, type RackDoorStyle, type RackSpec } from './rack.model';

/** How far a door swings open (degrees). */
export const DOOR_MAX_DEG = 110;
/** Door thickness, the width of its frame bars and the gap that keeps it clear of the rails (m). */
export const DOOR_T = 0.03;
export const DOOR_BAR = 0.028;
const DOOR_CLEAR = 0.004;

export type DoorFace = 'front' | 'rear';

/** A door in the rack frame. The hinge is a vertical axis at x = `hingeX`, z = `z`; the leaf reaches from the hinge toward the middle (`reach` = +1 or -1 along x). */
export type DoorLayout = {
  face: DoorFace;
  style: RackDoorStyle;
  w: number;
  h: number;
  /** Height of the door's bottom edge above the rack's floor. */
  y0: number;
  z: number;
  hingeX: number;
  reach: 1 | -1;
  /** `rotation.y` of the door group is this times the angle in radians: positive swings the leaf outward. */
  turn: 1 | -1;
};

type Footprint = { w: number; d: number };

/**
 * The front door hinges on the side `doors.hinge` names (seen from the front, default right); the rear door is the mirror of it, so seen from the back the two hinges
 * are on the same side. Both stand flush with the cabinet's outer face, or just clear of the rails when the rails sit that far out.
 */
export function doorLayout(def: Footprint, spec: RackSpec, face: DoorFace): DoorLayout | null {
  const style = spec.doors?.[face];
  if (!style) return null;
  const front = face === 'front';
  const hingeSide: 1 | -1 = (spec.doors?.hinge ?? 'right') === 'right' ? 1 : -1; // seen from the front: right is +x
  const side = front ? hingeSide : (-hingeSide as 1 | -1);
  const railZ = front ? spec.front : spec.front - spec.depth;
  const z = front
    ? Math.max(def.d / 2 - DOOR_T / 2, railZ + DOOR_T / 2 + DOOR_CLEAR)
    : Math.min(-def.d / 2 + DOOR_T / 2, railZ - DOOR_T / 2 - DOOR_CLEAR);
  const w = def.w - 0.004;
  return {
    face,
    style,
    w,
    h: spec.u * U_M,
    y0: spec.base,
    z,
    hingeX: side * (w / 2),
    reach: -side as 1 | -1,
    turn: (side * (front ? 1 : -1)) as 1 | -1,
  };
}

export type Box = { p: [number, number, number]; s: [number, number, number] };

/** The frame of a door in the door's own frame (origin on the hinge axis at the door's bottom, the leaf toward `reach`): four bars and a handle on the free edge. */
export function doorBoxes(l: Pick<DoorLayout, 'w' | 'h' | 'reach' | 'face'>): Box[] {
  const { w, h, reach } = l;
  const out = l.face === 'front' ? 1 : -1; // the leaf's outer face
  const mid = (reach * w) / 2;
  const free = reach * (w - DOOR_BAR / 2);
  return [
    { p: [mid, DOOR_BAR / 2, 0], s: [w, DOOR_BAR, DOOR_T] },
    { p: [mid, h - DOOR_BAR / 2, 0], s: [w, DOOR_BAR, DOOR_T] },
    { p: [(reach * DOOR_BAR) / 2, h / 2, 0], s: [DOOR_BAR, h - 2 * DOOR_BAR, DOOR_T] },
    { p: [free, h / 2, 0], s: [DOOR_BAR, h - 2 * DOOR_BAR, DOOR_T] },
    { p: [free - reach * 0.012, h / 2, out * DOOR_T * 0.9], s: [0.012, 0.12, 0.012] },
  ];
}

/** The panel inside the frame: its centre and size in the door's frame. */
export function doorPanel(l: Pick<DoorLayout, 'w' | 'h' | 'reach'>): Box {
  return { p: [(l.reach * l.w) / 2, l.h / 2, 0], s: [l.w - 2 * DOOR_BAR, l.h - 2 * DOOR_BAR, 0] };
}

/**
 * The angle (degrees) a door is drawn at: fully open while its contact sensor says open, and otherwise only while the view has it open (doorAngle in rack-door.utils.ts).
 * `sensor` is undefined for a door with no contact linked. The front door's view flag is "the panel has the rack open", the rear door's "the panel looks at the rear".
 */
export const doorTarget = (sensor: DoorState | undefined, viewOpen: boolean): number =>
  doorAngle(sensor, viewOpen, DOOR_MAX_DEG).angle;

/** An easing state: the angle (degrees) and its speed (degrees per second). */
export type Swing = { a: number; v: number };

const OMEGA = 7; // rad/s: a door settles in about 0.7 s, never overshooting
const SETTLE_DEG = 0.05;
const SETTLE_SPEED = 0.5;
const MAX_DT = 0.05; // a frame that came late must not fling the door

/** One step of a critically damped spring toward `target`: smooth start and stop, no overshoot. Snaps (v = 0) once it is within a twentieth of a degree and nearly still. */
export function swingStep(s: Swing, target: number, dt: number): Swing {
  const h = Math.min(Math.max(dt, 0), MAX_DT);
  const x = s.a - target;
  const e = Math.exp(-OMEGA * h);
  const t = (s.v + OMEGA * x) * h;
  const next = { a: target + (x + t) * e, v: (s.v - OMEGA * t) * e };
  return Math.abs(next.a - target) < SETTLE_DEG && Math.abs(next.v) < SETTLE_SPEED
    ? { a: target, v: 0 }
    : next;
}

export const swingDone = (s: Swing, target: number): boolean => s.a === target && s.v === 0;
