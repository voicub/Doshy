// How often the swaying garden needs a picture (src/core/lib/frame-pacer.utils.ts, keepAlive). Pure.

/** Below this bend (air under about 0.3 m/s) a crown swings by less than 2 cm, about a pixel on screen: it asks for no frames, so a still garden idles like a still room (the next heartbeat frame, every couple of seconds, catches up). */
export const CALM_BEND = 0.1;
/** Below this bend (a light breeze, under about 3 m/s) the sway reads fine at 20 pictures a second; stronger wind flutters faster and keeps the tier's ambient rate. */
export const LIGHT_BEND = 0.35;
export const LIGHT_SWAY_MS = 50;

/** The frame spacing the plants ask for at this wind bend (0..1): null = none (the garden is still), 0 = no wish (the tier's ambient rate), else the slowest rate that still reads as sway. */
export function swayEveryMs(bend: number): number | null {
  if (bend <= CALM_BEND) return null;
  return bend < LIGHT_BEND ? LIGHT_SWAY_MS : 0;
}
