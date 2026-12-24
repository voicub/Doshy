/** What a model light is, which decides how it hangs and where its emitter starts (src/features/catalog/domain/light-model-role.utils.ts). */
export type LightRole = 'floor' | 'pendant' | 'wall' | 'strip' | 'spot';

/**
 * The light a piece carries. `y` is metres above the piece's base, `x` and `z` metres from its centre (all at the piece's own size: a resized item moves the
 * emitter with it). Catalog lamps have only `y` and `color` (and `k`); the rest is for pieces made from an imported model.
 */
export type LightSpec = {
  y: number;
  color: string;
  /** Intensity scale (default 1) for fixtures that share a spot, e.g. the three heads of one lamp. */
  k?: number;
  /** Sideways offset of the emitter from the piece's centre (m), for a model whose bulb is not in the middle. */
  x?: number;
  z?: number;
  /** A piece made from a model that is a light: how it hangs and what the emitter defaults to. Absent on catalog lamps. */
  role?: LightRole;
  /** The glow of a model's glowing material shimmers like fairy lights (1) or a candle flame (2); steady under reduced motion. */
  twinkle?: number;
};
