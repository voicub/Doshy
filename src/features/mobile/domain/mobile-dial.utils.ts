// The thermostat dial's geometry (docs/mobile.md): a 270 degree arc from the lower left over the top to the lower right. Pure; the component only draws these numbers.

/** The arc spans this share of the full circle (270 of 360 degrees); the SVG circle uses pathLength 100, so lengths are in percent of the circle. */
export const DIAL_ARC = 75;
/** The arc starts at 135 degrees clockwise from 3 o'clock (the lower left). */
export const DIAL_START_DEG = 135;

/** Where `value` sits between `min` and `max`, 0..1 (a bad range or a value outside it is clamped, never NaN). */
export function dialFraction(value: number, min: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max) || max <= min)
    return 0;
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

/** The `stroke-dashoffset` that leaves the first `fraction` of the arc drawn (dash length DIAL_ARC, gap 100). */
export const dialOffset = (fraction: number): number => DIAL_ARC * (1 - fraction);

/** Rotation in degrees of a marker that starts at 3 o'clock to put it at `fraction` of the arc. */
export const dialAngle = (fraction: number): number => DIAL_START_DEG + 270 * fraction;
