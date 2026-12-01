import { BASE_DECOR_SPLITS } from './catalog-splits-decor-base.utils';
import { FUN_SPLITS } from './catalog-splits-decor-fun.utils';
import { HOME_SPLITS } from './catalog-splits-decor-home.utils';
import { PLANT_SPLITS } from './catalog-splits-decor-plants.utils';
import { WALL_SPLITS } from './catalog-splits-decor-wall.utils';
import type { SplitSpec } from './catalog-split-kit.utils';

// Decor, fun, wall and plant composites. Each record's specs live next to its theme; this only aggregates them for ALL_SPLITS.
export const DECOR_SPLITS: SplitSpec[] = [
  ...HOME_SPLITS,
  ...FUN_SPLITS,
  ...WALL_SPLITS,
  ...PLANT_SPLITS,
  ...BASE_DECOR_SPLITS,
];
