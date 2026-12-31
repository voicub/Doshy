import type { Tier } from '@/core/lib/quality.store';

/**
 * Level of detail by how big a piece is ON THE SCREEN, not how far it is: an imported model draws its full level while it is big enough to show the
 * detail, its "far" level (about a sixth of the triangles) when it is small, and nothing when it is a speck. Pure; the driver that applies it
 * is `src/features/scene3d/presentation/model-lod-driver.tsx`.
 */
export type LodLevel = 'near' | 'far' | 'cull';

export type LodPolicy = {
  /** Under this many pixels across (the bounding sphere's diameter) a piece is not drawn at all. */
  cullPx: number;
  /** Under this many pixels across the far level is drawn (when the file has one); Infinity: always the far level (Eco and Light). */
  farPx: number;
  /**
   * A model with refracting glass (a washing machine porthole, a fridge door) draws the refraction only while the model is at least this many pixels across: the refraction
   * costs a whole second pass over the scene (src/features/models/domain/model-glass.utils.ts) and cannot be seen on a few dozen pixels. Infinity: plain see-through glass
   * always (the tiers that cannot pay for it at all).
   */
  glassPx: number;
};

/** How much bigger than its switch size a piece must get before it changes back: stops a piece on the border from flickering between two levels as the view eases. */
export const LOD_HYSTERESIS = 0.2;

/**
 * Per tier. Eco and Light always draw the far level of a file that has one (like before); the others draw the near level until the piece is small. Measured
 * against the pictures at 1366 x 768 (docs/performance-runtime.md, "Many models").
 */
export const TIER_LOD: Record<Tier, LodPolicy> = {
  eco: { cullPx: 4, farPx: Infinity, glassPx: Infinity },
  low: { cullPx: 3, farPx: Infinity, glassPx: Infinity },
  medium: { cullPx: 3, farPx: 90, glassPx: Infinity },
  high: { cullPx: 3, farPx: 60, glassPx: 240 },
  ultra: { cullPx: 2, farPx: 40, glassPx: 160 },
};

/** Pixels per metre of an orthographic camera (its zoom) or of a perspective one at `distance` metres from the camera. */
export function pixelsPerMetre(
  camera: { ortho: true; zoom: number } | { ortho: false; fovDeg: number; viewportH: number },
  distance: number,
): number {
  if (camera.ortho) return camera.zoom;
  const d = Math.max(distance, 1e-3);
  return camera.viewportH / (2 * d * Math.tan((camera.fovDeg * Math.PI) / 360));
}

/** How many pixels across a bounding sphere of `radius` metres is. */
export const sphereDiameterPx = (radius: number, ppm: number): number => 2 * radius * ppm;

/**
 * The level a piece should be drawn at, given its size in pixels and the level it has now. Going to a rougher level happens at the switch size, coming back
 * only at the switch size plus `LOD_HYSTERESIS`, so the view easing past a border never flips a piece every frame.
 */
export function lodLevel(
  px: number,
  prev: LodLevel,
  policy: LodPolicy,
  hasFar: boolean,
  hysteresis = LOD_HYSTERESIS,
): LodLevel {
  const grow = 1 + hysteresis;
  if (px < policy.cullPx * (prev === 'cull' ? grow : 1)) return 'cull';
  if (!hasFar) return 'near';
  if (policy.farPx === Infinity) return 'far';
  return px < policy.farPx * (prev === 'near' ? 1 : grow) ? 'far' : 'near';
}

/** Does a model of `px` pixels across draw its glass refracting? Coming back from plain glass needs the size plus `LOD_HYSTERESIS`, like the levels. */
export const glassRefracts = (
  px: number,
  was: boolean,
  policy: LodPolicy,
  hysteresis = LOD_HYSTERESIS,
): boolean => px >= policy.glassPx * (was ? 1 : 1 + hysteresis);

/** What a piece costs in triangles at a level: its near count, its far count (the near one when the file has no far level) or nothing. */
export const trianglesAt = (
  level: LodLevel,
  near: number,
  far: number | null | undefined,
): number => (level === 'cull' ? 0 : level === 'far' ? (far ?? near) : near);
