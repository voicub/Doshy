// Placing a measured drawing on the plan: the unit it is in, its real size, a turn to square it up, and the two-point match that lines it up on walls already there. Pure.
import type { Pt } from '@/features/plans/domain/plan.model';
import type { LengthUnit, Measured } from './floor-import.model';
import {
  IDENTITY,
  applyXform,
  dominantAngle,
  transformMeasured,
  wallsBox,
  type Xform,
} from './import-geom.utils';
import { UNIT_M, longestSide } from './import-units.utils';

const RAD = Math.PI / 180;

/** The transform that carries the point `a1` onto `b1` and `a2` onto `b2` (the person clicked a corner on the drawing and the same corner on the plan, twice). Scale is kept at 1 unless `fit` is set. Null when the two points coincide. */
export function twoPointMatch(a1: Pt, a2: Pt, b1: Pt, b2: Pt, fit = false): Xform | null {
  const [da, db] = [Math.hypot(a2.x - a1.x, a2.y - a1.y), Math.hypot(b2.x - b1.x, b2.y - b1.y)];
  if (da < 1e-9 || db < 1e-9) return null;
  const turn = (Math.atan2(b2.y - b1.y, b2.x - b1.x) - Math.atan2(a2.y - a1.y, a2.x - a1.x)) / RAD;
  const scale = fit ? db / da : 1;
  const moved = applyXform({ scale, turn, dx: 0, dy: 0 }, a1);
  return { scale, turn, dx: b1.x - moved.x, dy: b1.y - moved.y };
}

/** The turn that makes the walls mostly level and upright (0 when they already are or there are none). */
export const squareUpTurn = (m: Pick<Measured, 'walls'>): number => -dominantAngle(m.walls);

/** The drawing in metres: coordinates and sizes times the unit, optionally rescaled so its longest side is `realLongest` metres (the reference length). */
export function toMetres(m: Measured, unit: LengthUnit, realLongest?: number): Measured {
  const k = UNIT_M[unit];
  const side = longestSide(m) * k;
  const fit = realLongest && side > 0 ? realLongest / side : 1;
  return transformMeasured(m, { ...IDENTITY, scale: k * fit });
}

/** The drawing moved so the middle of its walls sits on `centre`, after the turn about that middle (degrees). */
export function placeAt(m: Measured, centre: Pt, turn = 0): Measured {
  const box = wallsBox(m.walls);
  if (!box) return m;
  const mid = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  const turned = applyXform({ scale: 1, turn, dx: 0, dy: 0 }, mid);
  return transformMeasured(m, { scale: 1, turn, dx: centre.x - turned.x, dy: centre.y - turned.y });
}
