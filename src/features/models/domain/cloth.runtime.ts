import { chooseAwake } from './cloth-budget.utils';

/**
 * Two small registries the scene's model curtains share, read by the frame callbacks (nothing here is React state): which curtains may simulate this frame (the tier's
 * `cloth.awake` nearest), and the taps that nudge a curtain (a Live mode tap reaches the curtain's drawing without any prop or render).
 */
const wanting = new Map<string, number>();
let allowed = new Set<string>();
let stamp = -1;

/**
 * A curtain asks, once per frame, to simulate: `dist` is how far it is from the view. The answer comes from the frame before (every curtain's ask is in by then), so a curtain that
 * becomes the nearest starts one frame later. `now` is the frame's time; `max` the tier's limit.
 */
export function askAwake(id: string, dist: number, now: number, max: number): boolean {
  if (now !== stamp) {
    allowed = chooseAwake(
      [...wanting].map(([key, d]) => ({ id: key, dist: d })),
      max,
    );
    wanting.clear();
    stamp = now;
  }
  wanting.set(id, dist);
  return allowed.has(id);
}

/** A curtain leaves the scene (or stops asking): it no longer holds a place. */
export function dropAwake(id: string): void {
  wanting.delete(id);
  allowed.delete(id);
}

/**
 * One frame of a curtain's turn. `wants`: it is shown, near and big enough. A curtain that does not want to simulate gives its place up; one that wants to but is not (yet) among the
 * nearest keeps asking, because the choice is made from the asks of the frame before: dropping it on a "no" would leave nobody asking, so nobody would ever be chosen.
 */
export function turnToSimulate(
  id: string,
  wants: boolean,
  dist: number,
  now: number,
  max: number,
): boolean {
  if (!wants) {
    dropAwake(id);
    return false;
  }
  return askAwake(id, dist, now, max);
}

export type NudgeAt = { x: number; y: number; z: number };
const nudges = new Map<string, (worldPoint: NudgeAt) => void>();

/** The drawing of curtain `id` listens for taps; returns the way to stop. */
export function onNudge(id: string, fn: (worldPoint: NudgeAt) => void): () => void {
  nudges.set(id, fn);
  return () => {
    if (nudges.get(id) === fn) nudges.delete(id);
  };
}

/** A tap landed on curtain `id` at a world point: it swings a little. Nothing happens when that curtain is not simulated. */
export function nudgeCloth(id: string, worldPoint: NudgeAt): void {
  nudges.get(id)?.(worldPoint);
}
