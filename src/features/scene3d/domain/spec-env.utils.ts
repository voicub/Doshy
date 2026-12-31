import type { Material } from 'three';

// three scales BOTH halves of the image based light by one number, `scene.environmentIntensity`: the soft light that fills the shadows (the diffuse half) and what a
// polished surface mirrors (the specular half). The painted sky is kept dim on purpose, brighter and the sun's shadows wash out, and so steel, glass and lacquer mirror a dim
// room and draw as charcoal (a material's own `envMapIntensity` is ignored when the environment is the scene's). This gives the specular half its own gain: the radiance
// lookup of three's `envmap_physical_pars_fragment` is multiplied by a `SPEC_ENV_GAIN` define that a material sets for itself (default 1, so every other material compiles as
// before). A few distinct values only (`SPEC_GAIN`), because each value is one more shader program. This file is pure and light (types only): the patch of the shader chunk
// itself is `spec-env-install.utils.ts`, which reaches three's whole chunk table and so is imported only by the scene's material builders, never by a first-load module.

/** The gains in use (one value for all: each distinct value is another set of shader programs, measured +17 at Detailed); everything else stays at 1. */
export const SPEC_GAIN = { metal: 2.2, glass: 2.2, coat: 2.2 } as const;
/** Metalness from which a material counts as a metal; clearcoat from which it counts as coated. */
const METAL_FROM = 0.5;
const COAT_FROM = 0.3;

/** The gain a look gets: metals and glass mirror the sky at full strength, a coat a little less, the rest as three draws it. */
export function specGainOf(look: { metal: number; clearcoat: number }, glass = false): number {
  if (glass) return SPEC_GAIN.glass;
  if (look.metal >= METAL_FROM) return SPEC_GAIN.metal;
  return look.clearcoat >= COAT_FROM ? SPEC_GAIN.coat : 1;
}

/** Gives `material` its specular gain (a no-op for 1). Call before the first draw: the define is part of the shader program. Returns the material. */
export function withSpecGain<M extends Material>(material: M, gain: number): M {
  if (gain === 1) return material;
  material.defines = { ...material.defines, SPEC_ENV_GAIN: gain.toFixed(2) };
  material.needsUpdate = true;
  return material;
}
