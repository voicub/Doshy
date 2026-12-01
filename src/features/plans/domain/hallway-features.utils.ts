// Where the fixtures of the building's shared corridor stand: the stairwell door and the window at its ends, the lift and the neighbours' doors on the far wall, the extinguisher and the
// mailboxes on the flat's own wall. Pure; hallway.utils.ts calls it once the corridor's extent is known.
import type { HallLook } from './hallway-look.utils';

export type HallFeature = {
  kind: 'lift' | 'neighbour' | 'stairwell' | 'window' | 'extinguisher' | 'mailboxes';
  /** which wall carries it: the far wall opposite the flat, the flat's own wall, or an end wall */
  wall: 'far' | 'near' | 'end';
  /** centre along the corridor (local x); for an end wall, which end */
  x: number;
  /** neighbours: their flat number; doormat in front of it */
  number?: number;
  mat?: boolean;
};

const SLOT_FIRST = 1.9; // neighbours' doors stand on a grid of slots, metres from the stairwell end wall
const SLOT_STEP = 1.5;
const LIFT_NEAR = 1.7;
const END_CLEAR = 0.35; // free wall kept between the lift's casing and an end wall
const NEIGHBOUR_HALF = 0.55;
const NEIGHBOUR_GAP = 0.1;

export function hallFeatures(
  h: { x0: number; x1: number; stairEnd: 1 | -1; spans: [number, number][] },
  look: HallLook,
): HallFeature[] {
  const len = h.x1 - h.x0;
  const at = (d: number) => (h.stairEnd === 1 ? h.x1 - d : h.x0 + d);
  const inSpan = (x: number, half: number) =>
    h.spans.some(([a, b]) => x - half >= a && x + half <= b);
  const out: HallFeature[] = [{ kind: 'stairwell', wall: 'end', x: h.stairEnd }];
  if (look.windows) out.push({ kind: 'window', wall: 'end', x: -h.stairEnd });
  const half = (look.lift.width + 0.38) / 2;
  const place = { near: LIFT_NEAR, middle: len / 2, far: len - 1.0 }[look.lift.at];
  const liftD = Math.min(Math.max(place, half + END_CLEAR), len - half - END_CLEAR);
  const hasLift = look.lift.on && liftD - half >= END_CLEAR - 1e-9;
  if (hasLift) out.push({ kind: 'lift', wall: 'far', x: at(liftD) });
  const slots: number[] = [];
  for (let d = SLOT_FIRST; d + NEIGHBOUR_HALF <= len - 0.25; d += SLOT_STEP)
    if (!hasLift || Math.abs(d - liftD) >= half + NEIGHBOUR_HALF + NEIGHBOUR_GAP) slots.push(d);
  const used = slots.slice(0, look.neighbours.count);
  const matAt = Math.min(1, used.length - 1);
  used.forEach((d, i) =>
    out.push({
      kind: 'neighbour',
      wall: 'far',
      x: at(d),
      number: look.neighbours.first + 2 * i,
      mat: look.neighbours.mats === 'all' || (look.neighbours.mats === 'one' && i === matAt),
    }),
  );
  if (look.extinguisher && inSpan(at(0.7), 0.2))
    out.push({ kind: 'extinguisher', wall: 'near', x: at(0.7) });
  if (look.mailboxes && inSpan(at(2.4), 0.6))
    out.push({ kind: 'mailboxes', wall: 'near', x: at(2.4) });
  return out;
}
