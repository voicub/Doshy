import type { Def } from './catalog.utils';
import { ITEMS_SOFT_BATH } from './catalog-items-soft-bath.utils';
import { ITEMS_SOFT_BEDDING } from './catalog-items-soft-bedding.utils';
import { ITEMS_SOFT_LYING } from './catalog-items-soft-lying.utils';
import { ITEMS_SOFT_PILLOWS } from './catalog-items-soft-pillows.utils';
import { ITEMS_SOFT_THROWS } from './catalog-items-soft-throws.utils';
import { ITEMS_SOFT_TOYS } from './catalog-items-soft-toys.utils';

// Soft furnishings library: every textile is its own item, placeable on any surface.
export const ITEMS_SOFT: Record<string, Def> = {
  ...ITEMS_SOFT_PILLOWS,
  ...ITEMS_SOFT_LYING,
  ...ITEMS_SOFT_BEDDING,
  ...ITEMS_SOFT_THROWS,
  ...ITEMS_SOFT_BATH,
  ...ITEMS_SOFT_TOYS,
};
