import { cross, norm, type Level } from './veg-builder.utils';
import type { Rng, V3 } from '@/core/utils/math-util.utils';

/** Leaf-card size at each foliage level relative to the original: finer leaves as the count grows (coverage still rises, see LEVEL_MULT). */
export const CARD_SCALE: Record<Level, number> = { 0: 1, 1: 0.9, 2: 0.74, 3: 0.62 };
/** Conifer spray density and width per level: more, narrower branch sprays. */
export const SPRAY_MULT: Record<Level, number> = { 0: 1, 1: 1.7, 2: 2.5, 3: 3.4 };
export const SPRAY_W: Record<Level, number> = { 0: 1, 1: 0.8, 2: 0.66, 3: 0.56 };
/** The sprig tile of the denser levels where the species has one, else the original cluster tile. */
export const tileAt = (lv: Level, base: number, sprig?: number) =>
  lv && sprig !== undefined ? sprig : base;
/** A tone scaled by k (k = 1 returns the same values). */
export const dim = (t: V3, k: number): V3 => [t[0] * k, t[1] * k, t[2] * k];

export const UP: V3 = [0, 1, 0];
export const GOLDEN = 2.399963;
export const pick = (w: number[], x: number) => {
  let t = x * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) if ((t -= w[i]) < 0) return i;
  return w.length - 1;
};
export const perp = (d: V3, rng: Rng): V3 =>
  norm(cross(d, [rng() - 0.5, rng() - 0.5, rng() - 0.5]));
