// Volumetric light: light made visible in the air. Sun shafts through windows and doors, soft cones and halos around lit lamps, and the haze that makes both easier to see.
// This module is the pure part: which mode a tier and a choice give, what a mode allows, and how the weather and the time of day scale what is drawn. No browser, no three.
// The 3D side: src/features/daylight/presentation/shafts.tsx (sun), src/features/devices/presentation/lamp-volume.tsx (lamps), the raymarched rays in godrays.utils.ts.
import type { GodraysChoice, GodraysMode } from './godrays.utils';
import { resolveGodrays } from './godrays.utils';

/** off: nothing is drawn. cheap: lamp cones and halos, sun shafts through openings (Balanced and up: they need `ambient`), static noise. full: cheap plus drifting noise, more lamps and the raymarched God rays. */
export type VolumetricMode = 'off' | 'cheap' | 'full';
/** What the owner picked: Automatic (the tier's own default) or a mode. */
export type VolumetricChoice = 'auto' | VolumetricMode;

export const VOLUMETRIC_MODES: readonly VolumetricMode[] = ['off', 'cheap', 'full'];
export const VOLUMETRIC_CHOICES: readonly VolumetricChoice[] = ['auto', ...VOLUMETRIC_MODES];
export const VOLUMETRIC_LABEL: Record<VolumetricChoice, string> = {
  auto: 'Automatic',
  off: 'Off',
  cheap: 'Simple',
  full: 'Full',
};

export const isVolumetricChoice = (v: unknown): v is VolumetricChoice =>
  typeof v === 'string' && (VOLUMETRIC_CHOICES as readonly string[]).includes(v);

/** The saved choice at load; settings saved before it existed (or damaged) mean Automatic. */
export const restoredVolumetric = (saved: unknown): VolumetricChoice =>
  isVolumetricChoice(saved) ? saved : 'auto';

/** How many lamps may draw a cone or a halo at once (the first lamps in line, `lampRank`): each is one extra draw call. */
const LAMPS: Record<VolumetricMode, number> = { off: 0, cheap: 6, full: 14 };
export const volumeLamps = (mode: VolumetricMode): number => LAMPS[mode];

/** The mode in force: the owner's pick, or on Automatic the tier's own default. */
export const resolveVolumetric = (
  base: VolumetricMode,
  choice: VolumetricChoice,
): VolumetricMode => (choice === 'auto' ? base : choice);

/**
 * The God rays mode that goes with a volumetric mode. A mode picked in the God rays row is the owner's own and stands (the film post stack still decides whether it can run).
 * On Automatic the rays are part of Full: the tier's own default, or Soft where the tier has none; Off and Simple draw none.
 */
export function godraysWithin(
  volumetric: VolumetricMode,
  base: GodraysMode,
  fx: 'film' | 'lite' | 'none',
  software: boolean,
  choice: GodraysChoice,
): GodraysMode {
  if (choice !== 'auto') return resolveGodrays(base, fx, software, choice);
  if (volumetric !== 'full') return 'off';
  return resolveGodrays(base === 'off' ? 'soft' : base, fx, software, 'auto');
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** 0 clear air .. 1 thick: fog proper, and a part of heavy rain and snow. Thicker air scatters more light, so beams and halos read stronger in it. */
export const airHaze = (w: { fog: number; rain: number; snow: number }): number =>
  clamp01(Math.max(w.fog, w.rain * 0.5, w.snow * 0.6));

/** What a lamp's cone and halo are multiplied by: faint against a bright day, full against the dark, up to 1.9 times in thick air. */
export const lampGain = (daylight: number, air: number): number =>
  (1 - 0.6 * smooth(0.3, 0.9, daylight)) * (1 + 0.9 * air);

/** What the sun's shafts are multiplied by in the air (their sun share is already dimmed by cloud: src/features/sky/presentation/sky-driver.tsx). */
export const sunShaftGain = (air: number): number => 1 + 0.5 * air;

/** What the raymarched rays' density is multiplied by. */
export const raysHaze = (air: number): number => 1 + 0.8 * air;

/** Haze in eighths: the God rays are told again only when this changes. */
export const quantizeHaze = (air: number): number => Math.round(clamp01(air) * 8) / 8;

/** Beyond this distance (m) a walker sees no lamp volume at all; it fades out over the last `VIEW_FADE`. The isometric camera has no such limit. */
export const VIEW_FAR = 18;
export const VIEW_FADE = 6;
export const viewFade = (distance: number): number =>
  1 - smooth(VIEW_FAR - VIEW_FADE, VIEW_FAR, distance);
