import { WALK_LIGHTING_DEFAULT, type WalkRig } from './walk-light.utils';

/**
 * The walkthrough's lighting rig as the renderer sees it this frame (walk-light.utils.ts): written by the walker (WalkRig) each frame, read by the sky driver when it builds the look.
 * A mutable singleton like `live` in src/features/sky/domain/sky-live.runtime.ts: nothing here is React state, so easing it never re-renders anything. `on` is false outside a walk.
 */
export const walkRig: WalkRig = { on: false, mode: WALK_LIGHTING_DEFAULT, room: 1, amount: 0 };
