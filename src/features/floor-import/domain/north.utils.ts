// Setting the plan's north (`Plan.bearing`: the compass bearing, degrees clockwise from true north, of the direction that is UP on the plan) from something the person can see
// on the picture or the drawing. Pure.
import type { Pt } from '@/features/plans/domain/plan.model';

/** Compass bearing 0..359 of an angle in degrees. */
export const wrapBearing = (deg: number): number => ((Math.round(deg) % 360) + 360) % 360;

/** The eight directions a person can pick for a line they clicked along ("this street runs north", "the arrow on the drawing points north east"). */
export const HEADINGS = [
  { label: 'North', deg: 0 },
  { label: 'North east', deg: 45 },
  { label: 'East', deg: 90 },
  { label: 'South east', deg: 135 },
  { label: 'South', deg: 180 },
  { label: 'South west', deg: 225 },
  { label: 'West', deg: 270 },
  { label: 'North west', deg: 315 },
] as const;

/**
 * The plan's bearing when the line from `a` to `b` (plan metres, y down) points at the compass heading `heading` (degrees clockwise from north).
 * The line turns clockwise from "up" by atan2(dx, -dy); so up is that much anticlockwise of the heading. Null when the two points coincide.
 */
export function bearingFromLine(a: Pt, b: Pt, heading: number): number | null {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  if (Math.hypot(dx, dy) < 1e-6) return null;
  const clockwiseFromUp = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return wrapBearing(heading - clockwiseFromUp);
}

/** The bearing for a compass needle dragged to `pointer` about the dial centre `c` (screen axes, y down): the needle shows where NORTH is, so up on the plan is turned the other way. */
export function bearingFromDial(c: Pt, pointer: Pt): number | null {
  const [dx, dy] = [pointer.x - c.x, pointer.y - c.y];
  if (Math.hypot(dx, dy) < 1e-6) return null;
  const northClockwiseFromUp = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return wrapBearing(-northClockwiseFromUp);
}
