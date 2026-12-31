// The procedural sky environment (src/features/sky/presentation/sky-env.tsx) is painted once, with its big soft "sun" box at a fixed spot. Turning the whole environment about the
// vertical axis so that box stands where the real sun does makes the reflections on glossy surfaces and the sky light on the sun side agree with the sun's own highlight and
// shadow, through the day. Pure.

/** Where the sun box of the painted sky stands (metres, x east, y up, z south): the position of its light-former. */
export const SUN_BOX: readonly [number, number, number] = [-10, 14, 6];
const SUN_BOX_AZIMUTH = Math.atan2(SUN_BOX[0], SUN_BOX[2]);
/** Below this horizontal share of the sun direction (the sun overhead) the azimuth is not defined: the environment keeps its turn. */
const MIN_HORIZONTAL = 0.05;

/**
 * The turn (radians about +y, what `scene.environmentRotation.y` takes) that puts the sun box under the sun direction `(x, z)` (a unit sun vector; only the horizontal part
 * counts). `previous` is returned while the sun stands overhead.
 */
export function envTurnFor(x: number, z: number, previous: number): number {
  if (Math.hypot(x, z) < MIN_HORIZONTAL) return previous;
  return Math.atan2(x, z) - SUN_BOX_AZIMUTH;
}
