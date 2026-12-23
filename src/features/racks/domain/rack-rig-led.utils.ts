// The status LEDs of a rack in 3D: where every LED quad is in the rack frame and what colour it shows for a given live state. One instanced mesh draws all of them
// (src/features/racks/presentation/rack-leds-mesh.tsx); the colours are rewritten only when the live signature changes (and while something blinks). Pure.
import { gearDefOf } from './rack-geometry.utils';
import { gearLeds, type LedKind } from './rack-leds.utils';
import type { RackStatus } from './rack-readout.utils';
import type { RigGear } from './rack-rig-gear.utils';
import type { LocalPose } from './rack-geometry.utils';
import { posesOf } from './rack-rig-merge.utils';
import type { RackSpec } from './rack.model';

/** Bars of a UPS battery gauge. */
export const BATTERY_BARS = 5;

/** One LED quad in the rack frame. `rot` = the piece's turn (a rear piece faces backwards). */
export type LedPlace = {
  dev: number;
  kind: LedKind;
  i: number;
  pos: [number, number, number];
  rot: 0 | 180;
  size: [number, number];
};

/** A piece's LEDs moved from the piece's own frame to the rack frame. `poses[dev]` = null skips the piece. */
export function ledPlaces(
  gear: readonly RigGear[],
  poses: readonly (LocalPose | null)[],
): LedPlace[] {
  const out: LedPlace[] = [];
  gear.forEach((g, dev) => {
    const def = gearDefOf(g.kind);
    const pose = poses[dev];
    if (!def || !pose) return;
    const s = pose.rot === 180 ? -1 : 1;
    for (const led of gearLeds(def))
      out.push({
        dev,
        kind: led.kind,
        i: led.i,
        pos: [pose.x + s * led.p[0], pose.y + led.p[1], pose.z + s * led.p[2]],
        rot: pose.rot,
        size: led.s,
      });
  });
  return out;
}

/** The LEDs of a whole rack: the merge plan's poses are reused so a piece's LEDs sit exactly where its faceplate is. */
export const rackLedPlaces = (spec: RackSpec, gear: readonly RigGear[]): LedPlace[] =>
  ledPlaces(gear, posesOf(spec, gear));

/** What a LED looks like, as a theme tone: the 3D side maps ok, warn, bad and info to the theme's own status colours. */
export type LedTone = 'ok' | 'warn' | 'bad' | 'info' | 'off' | 'idle' | 'hot';
export type LedLook = { tone: LedTone; /** 0..1 of the tone's brightness. */ k: number };

export type LedCtx = {
  status: RackStatus;
  /** 0..1, how busy the piece looks. */
  activity: number;
  /** Lit bars of a UPS battery gauge (0..5), when the piece reports one. */
  bars?: number;
  /** Activity LEDs flicker (Balanced and up, no reduced motion); false = they stay lit. */
  blink: boolean;
  /** The blink clock: a whole number that advances a few times a second. */
  tick: number;
  /** "Locate": every LED of the piece flashes hot. */
  locating: boolean;
};

const OFF: LedLook = { tone: 'off', k: 0 };

/** A cheap deterministic 0..1 per (LED, tick): the flicker looks random and never needs a random generator. */
export function flicker(i: number, tick: number): number {
  let h = (Math.imul(i + 1, 2654435761) ^ Math.imul(tick + 1, 40503)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  return (h % 1000) / 1000;
}

const on = (s: RackStatus): boolean => s === 'on';

/** The colour table of the rig (what each LED of a piece shows; the words are in docs/rack-manager.md). */
export function ledLook(kind: LedKind, i: number, c: LedCtx): LedLook {
  if (c.locating) return !c.blink || c.tick % 2 === 0 ? { tone: 'hot', k: 1 } : OFF;
  switch (kind) {
    case 'power':
      return c.status === 'on'
        ? { tone: 'ok', k: 1 }
        : c.status === 'problem'
          ? { tone: 'warn', k: 1 }
          : c.status === 'unknown'
            ? { tone: 'idle', k: 0.6 }
            : OFF;
    case 'link':
      return on(c.status)
        ? { tone: 'ok', k: 0.85 }
        : c.status === 'problem'
          ? { tone: 'warn', k: 0.7 }
          : OFF;
    case 'drive':
      return on(c.status) ? { tone: 'info', k: 0.9 } : OFF;
    case 'alert':
      return c.status === 'problem' ? { tone: 'bad', k: 1 } : OFF;
    case 'activity': {
      if (!on(c.status)) return OFF;
      if (!c.blink) return { tone: 'info', k: 0.4 + 0.6 * c.activity };
      if (c.activity <= 0) return { tone: 'info', k: 0.35 };
      return flicker(i, c.tick) < 0.25 + 0.75 * c.activity
        ? { tone: 'info', k: 1 }
        : { tone: 'info', k: 0.12 };
    }
    case 'battery': {
      if (c.bars === undefined) return on(c.status) ? { tone: 'idle', k: 0.5 } : OFF;
      if (i >= c.bars) return OFF;
      return { tone: c.bars <= 1 ? 'bad' : c.bars <= 2 ? 'warn' : 'ok', k: 1 };
    }
  }
}
