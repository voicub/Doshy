import { broadleaf } from './veg-species-broadleaf.utils';
import { column, spruce, palm } from './veg-species-tall.utils';
import { shrub, hedge } from './veg-species-shrub.utils';
import { blades, fern, bamboo, flowerPlant, bed, rock } from './veg-species-ground.utils';
import { tuft, clover, groundcover, mushroom, patch, litter } from './veg-species-cover.utils';
import type { Level, Mesh } from './veg-builder.utils';
import type { Broad } from './veg-species-broadleaf.utils';
import type { Spruce } from './veg-species-tall.utils';
import type { Shrub } from './veg-species-shrub.utils';
import type { Rng } from '@/core/utils/math-util.utils';

/** Builders of one species each. They draw into `m` at natural size (metres, y up, base at y = 0); `q` is the detail factor (1 near, 0.5 far). */
export type Build = (m: Mesh, rng: Rng, q: number, level: Level) => void;

export const BUILDERS = {
  broadleaf,
  column,
  spruce,
  palm,
  shrub,
  hedge,
  blades,
  fern,
  bamboo,
  flowerPlant,
  bed,
  tuft,
  clover,
  groundcover,
  rock,
  mushroom,
  patch,
  litter,
};
export type { Broad, Spruce, Shrub };
