// Frame pacing for a 3D view that may stay on for months (a wall display) on a small computer. Pure decisions, no timers and no browser: src/features/scene3d/presentation/frame-driver.tsx
// owns the timers. The scene does not draw at the screen's speed all the time: while the owner touches it it draws at the tier's rate (30 per second in the light tiers on a
// kiosk or small screen); something that moves on its own (a fan, rain, a glow pulse) while nobody touches draws at the slower "ambient" rate of the tier, and not at all while a
// finger scrolls a HUD panel; when nothing moves it draws one frame every couple of seconds (so the sun and the clock still creep along) and nothing in between, so a wall display
// idles at about zero CPU and GPU. Anything that moves on its own calls `keepAlive()` from its frame callback while it moves.
import type { Tier } from './quality.store';
import type { Vp } from './viewport.utils';

export const PACE = {
  /** After the owner touches the screen or the keys: keep drawing this long (the camera eases out, hover and drag follow the finger). */
  activeMs: 2500,
  /** After a frame nobody here asked for (a device changed, a panel opened, a reading arrived: the scene changed): keep drawing this long so new shaders, textures and layout settle. Easings keep themselves going with keepAlive(). */
  settleMs: 300,
  /** Nothing moves: one frame this often, so the sun, sky and clock keep up. */
  idleMs: 2000,
  /** Something that casts a shadow keeps moving (a fan, a drum, a swaying curtain): the sun's shadow map is redrawn at most this often. */
  shadowMs: 100,
  /** A finger is scrolling a HUD panel: frames nobody asked for (ambient motion) wait this long after the last move of the finger. */
  holdMs: 400,
  /** Nobody has touched the view for this long (a wall display, a card, a window left open): motion that moves on its own draws at the tier's slower "unattended" rate. A touch brings the normal rate back at once. */
  unattendedAfterMs: 300_000,
  /** While unattended, ambient motion may spend at most this share of a core on frames: the gap between two is at least the (smoothed) cost of a frame divided by it, so a heavy scene idles slower than a light one (a 70 ms Ultra frame: 5 a second, a 9 ms Eco frame: the tier's own unattended rate). */
  unattendedDuty: 0.3,
  /** ... but never slower than this (5 a second): below that the picture is not motion any more. */
  unattendedMaxMs: 200,
} as const;

/** 30 fps cap: 1000 / 30. */
export const FPS30_MS = 1000 / 30;
/** Motion that crawls (water drifting, cloud shadows creeping, about a pixel a frame): 10 pictures a second are as smooth as 60 for the eye. Pass it as `keepAlive(false, SLOW_MOTION_MS)`. */
export const SLOW_MOTION_MS = 100;

export type FramePolicy = {
  /** Shortest time between two frames in ms; 0 = the screen's refresh rate. */
  capMs: number;
  /** Shortest time between two frames while only things that move on their own keep the scene awake (nobody touches it); 0 = same as capMs. */
  ambientMs: number;
  /** Longest rate at which a moving shadow caster redraws the sun's shadow map while nobody touches the view. */
  shadowMs: number;
  /** The same while the owner touches the view (PACE.activeMs after the last touch): 0 = every frame, so the shadow of a door the owner just opened stays smooth. */
  ownerShadowMs: number;
  /** Shortest time between two frames of ambient motion once nobody has touched the view for PACE.unattendedAfterMs (never faster than ambientMs). */
  unattendedMs: number;
};

/** Ambient frame spacing per tier (ms): a spinning fan, swaying plants or a pulsing glow do not need 60 pictures a second, and on a small computer not even 30; 10 per second still reads as motion (Eco). Balanced and up: 30 a second (a 60 Hz screen used to draw the garden's sway 60 times a second for ever, docs/performance-runtime.md "Idle and long sessions"). */
const AMBIENT_MS: Record<Tier, number> = {
  eco: 100,
  low: 50,
  medium: FPS30_MS,
  high: FPS30_MS,
  ultra: FPS30_MS,
};
/** The same once nobody has touched the view for PACE.unattendedAfterMs: half of it, 5 a second on Eco. */
const UNATTENDED_MS: Record<Tier, number> = { eco: 200, low: 100, medium: 66, high: 66, ultra: 66 };
/**
 * How often a moving caster redraws the sun's shadow map: while only things that move on their own keep the scene awake (swaying plants, a turning fan: `ambient`), and while the
 * owner touches the view (`owner`: an orbit, a door just opened). The shadow pass is about half of a film tier's draw calls (docs/performance-runtime.md) and a plant's shadow moves a few
 * centimetres, so the film tiers redraw it at 10, 20 and 30 a second when nothing is touched; a still scene redraws it never. Eco: a fan's shadow barely changes. Balanced keeps 30 a
 * second under the owner's hand, Detailed and Ultra every frame.
 */
const SHADOW_MS: Record<Tier, { ambient: number; owner: number }> = {
  eco: { ambient: 500, owner: 500 },
  low: { ambient: PACE.shadowMs, owner: PACE.shadowMs },
  medium: { ambient: PACE.shadowMs, owner: 33 },
  high: { ambient: 50, owner: 0 },
  ultra: { ambient: 33, owner: 0 },
};

/** Which pacing a tier gets. Every tier idles when nothing moves; the heavy tiers on a normal desktop screen draw at the screen's rate while something moves. */
export function framePolicy(tier: Tier, vp: Vp, kiosk: boolean): FramePolicy {
  const small = vp !== 'regular';
  const capMs = tier === 'eco' || (tier === 'low' && (kiosk || small)) ? FPS30_MS : 0;
  return {
    capMs,
    ambientMs: AMBIENT_MS[tier],
    unattendedMs: UNATTENDED_MS[tier],
    shadowMs: SHADOW_MS[tier].ambient,
    ownerShadowMs: SHADOW_MS[tier].owner,
  };
}

type Pacer = {
  /** The owner did something: draw continuously for `ms` (default PACE.activeMs). */
  poke: (now: number, ms?: number) => void;
  /** The owner is here (a touch, a key, the page shown again): `poke`, and the unattended clock starts over. */
  touch: (now: number) => void;
  /** A frame starts at `now` (call before the scene's own frame callbacks). `planned`: this pacer asked for it (false = a React change, the camera controls or a resize asked).
   *  `cameraMoved`: the camera is not where it was last frame. Returns whether anything that casts a shadow may have moved since the last frame (a scene change that was not
   *  just the camera, a settle burst after one, or an animation still running): a tier that redraws the sun's shadow map only when needed does so on `true`. */
  begin: (now: number, planned: boolean, cameraMoved: boolean) => boolean;
  /** A frame ended at `now`. `kept`: something called keepAlive() during it; `shadowsMoved` (default: same as `kept`): something that casts a shadow did; `everyMs`: the fastest rate the things that kept it alive asked for (0 = no wish: the tier's ambient rate). Returns the delay in ms until the next frame should be requested. */
  end: (now: number, kept: boolean, shadowsMoved?: boolean, everyMs?: number) => number;
  /** A finger is moving over a HUD panel (not the 3D view): ambient frames wait until `ms` (default PACE.holdMs) after the last such move. */
  hold: (now: number, ms?: number) => void;
};

type PacerOptions = {
  ambientMs?: number;
  shadowMs?: number;
  ownerShadowMs?: number;
  unattendedMs?: number;
};

export function createPacer(
  capMs: number,
  {
    ambientMs = 0,
    shadowMs = PACE.shadowMs,
    ownerShadowMs = shadowMs,
    unattendedMs = ambientMs,
  }: PacerOptions = {},
  cfg: typeof PACE = PACE,
): Pacer {
  let activeUntil = 0; // frames at the tier's rate until then: the owner touched the view, or a scene change is settling
  let inputUntil = 0; // the same, for the owner's touch alone: a settle burst does not count as somebody being there
  let holdUntil = 0;
  let dirtyUntil = 0;
  let started = 0;
  let shadowPending = true; // a caster may have moved since the shadow map was drawn; the first frames after a (re)start draw everything, shadows included
  let shadowAt = -Infinity;
  let touchedAt = 0;
  let frameMs = 0; // smoothed cost of a frame (begin to end, ms)
  const poke = (now: number, ms: number = cfg.activeMs) => {
    activeUntil = Math.max(activeUntil, now + ms);
    inputUntil = Math.max(inputUntil, now + ms);
  };
  /** The shortest time between two shadow redraws of a moving caster right now: the owner is touching the view, or only ambient motion runs. */
  const shadowGap = (now: number) => (now < activeUntil ? ownerShadowMs : shadowMs);
  const unattended = (now: number) => now - touchedAt >= cfg.unattendedAfterMs;
  return {
    poke,
    touch(now) {
      touchedAt = now;
      poke(now);
    },
    hold(now, ms = cfg.holdMs) {
      touchedAt = now; // somebody is scrolling a panel: they are here
      holdUntil = Math.max(holdUntil, now + ms);
    },
    begin(now, planned, cameraMoved) {
      started = now;
      if (!planned) activeUntil = Math.max(activeUntil, now + cfg.settleMs);
      if (!planned && !cameraMoved) dirtyUntil = Math.max(dirtyUntil, now + cfg.settleMs);
      // a scene change redraws the shadows every frame of its settle burst; something that moves on its own, at most every shadowMs (a fan turning all day does not need 30 shadow passes a second)
      if (now >= dirtyUntil && !(shadowPending && now - shadowAt >= shadowGap(now))) return false;
      shadowPending = false;
      shadowAt = now;
      return true;
    },
    end(now, kept, shadowsMoved = kept, everyMs = 0) {
      if (shadowsMoved) shadowPending = true;
      frameMs = frameMs === 0 ? now - started : frameMs * 0.8 + (now - started) * 0.2;
      const owner = now < activeUntil; // the owner touched the 3D view lately: the tier's own rate
      // only things that move on their own keep the scene awake; while nobody has touched the view for a long while the settle bursts of scene changes (a sensor reading, a label) count as ambient too: they come several times a second on a home with live sensors and used to keep a heavy tier at full rate for ever
      const ambient = kept && (!owner || (now >= inputUntil && unattended(now)));
      if (!kept && !owner)
        return shadowPending
          ? Math.min(
              cfg.idleMs,
              Math.max(started + capMs - now, shadowAt + shadowGap(now) - now, 0),
            )
          : cfg.idleMs;
      // ambient motion draws at the tier's ambient rate, the rate its own makers asked for if slower, and slower still when nobody has touched the view for a long while (then a heavy scene backs off further, to a share of a core)
      const gap = ambient
        ? Math.max(
            capMs,
            ambientMs,
            everyMs,
            unattended(now)
              ? Math.max(unattendedMs, Math.min(frameMs / cfg.unattendedDuty, cfg.unattendedMaxMs))
              : 0,
          )
        : capMs;
      const wait = Math.max(0, started + gap - now);
      if (ambient && now < holdUntil) return Math.max(wait, holdUntil - now); // a finger scrolls a panel: motion on the side waits, shadows too
      // the last move of an animation must reach the shadow map even if nothing else asks for a frame (never sooner than the ambient rate allows)
      return shadowPending
        ? Math.min(
            wait,
            Math.max(
              started + capMs - now,
              shadowAt + Math.max(shadowGap(now), ambient ? gap : 0) - now,
              0,
            ),
          )
        : wait;
    },
  };
}

/** Shared with the scene's lights: whether the current frame may have moved a shadow caster (set by FrameDriver from Pacer.begin; true whenever no driver paces the loop). */
export const frameFlags = { shadowsDirty: true };

/** A HUD control that steers the scene (the walkthrough's joystick) dispatches this on `window`: the driver ignores touches on the HUD, since those usually only scroll a panel. */
export const WAKE_EVENT = 'housey:wake';

/** What was raised during a frame: `alive` = draw again straight away, `shadows` = something that casts a shadow moved, `everyMs` = the fastest rate any of the things that kept it alive asked for (0: no wish). */
export type Kept = { alive: boolean; shadows: boolean; everyMs: number };
const raised: Kept = { alive: false, shadows: false, everyMs: 0 };
const taken: Kept = { alive: false, shadows: false, everyMs: 0 };
/**
 * Called from a frame callback by anything that is moving on its own (an easing that has not arrived, a loop, a particle, a pulse): the next frame is drawn straight away.
 * `shadowsMoved` (default true): what moves casts a shadow, so the tiers that redraw the sun's shadow map only when needed redraw it. Pass false for things that do not
 * (glow, weather, overlays, the camera, material fades): the frame is drawn but the shadow pass is skipped, about a quarter of what a frame costs on a small GPU.
 * `everyMs` (default 0): this motion is happy with a frame every `everyMs` while nobody touches the view (a plant swaying in a light wind: 66 is plenty); the fastest of everything
 * raised in a frame wins, so a fan that asks for nothing still gets the tier's ambient rate.
 */
export const keepAlive = (shadowsMoved = true, everyMs = 0): void => {
  raised.everyMs = raised.alive ? Math.min(raised.everyMs, everyMs) : everyMs;
  raised.alive = true;
  if (shadowsMoved) raised.shadows = true;
};
/** Read and clear what was raised (the driver, once per frame, after every frame callback ran). The result is reused: read it before the next call. */
export const takeKept = (): Readonly<Kept> => {
  taken.alive = raised.alive;
  taken.shadows = raised.shadows;
  taken.everyMs = raised.everyMs;
  raised.alive = raised.shadows = false;
  raised.everyMs = 0;
  return taken;
};
