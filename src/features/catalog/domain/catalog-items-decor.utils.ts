import type { Def } from './catalog.utils';
import { ITEMS_DECOR_BATH } from './catalog-items-decor-bath.utils';
import { ITEMS_DECOR_BATH_CARE } from './catalog-items-decor-bath-care.utils';
import { ITEMS_DECOR_BOOKS } from './catalog-items-decor-books.utils';
import { ITEMS_DECOR_BOWLS } from './catalog-items-decor-bowls.utils';
import { ITEMS_DECOR_CANDLES } from './catalog-items-decor-candles.utils';
import { ITEMS_DECOR_CLOCKS } from './catalog-items-decor-clocks.utils';
import { ITEMS_DECOR_FRAMES } from './catalog-items-decor-frames.utils';
import { ITEMS_DECOR_KITCHEN } from './catalog-items-decor-kitchen.utils';
import { ITEMS_DECOR_ORNAMENTS } from './catalog-items-decor-ornaments.utils';
import { ITEMS_DECOR_PAPER } from './catalog-items-decor-paper.utils';
import { ITEMS_DECOR_TABLE } from './catalog-items-decor-table.utils';
import { ITEMS_DECOR_TOYS } from './catalog-items-decor-toys.utils';
import { ITEMS_DECOR_TRAYS } from './catalog-items-decor-trays.utils';
import { ITEMS_DECOR_VASES } from './catalog-items-decor-vases.utils';

/** Decorations and small objects, each its own item: books and paper, frames, ornaments, bowls and trays, candles, vases, clocks, table pieces, toys, bath and counter pieces. */
export const ITEMS_DECOR: Record<string, Def> = {
  ...ITEMS_DECOR_BOOKS,
  ...ITEMS_DECOR_PAPER,
  ...ITEMS_DECOR_FRAMES,
  ...ITEMS_DECOR_ORNAMENTS,
  ...ITEMS_DECOR_BOWLS,
  ...ITEMS_DECOR_TRAYS,
  ...ITEMS_DECOR_CANDLES,
  ...ITEMS_DECOR_VASES,
  ...ITEMS_DECOR_CLOCKS,
  ...ITEMS_DECOR_TABLE,
  ...ITEMS_DECOR_TOYS,
  ...ITEMS_DECOR_BATH,
  ...ITEMS_DECOR_BATH_CARE,
  ...ITEMS_DECOR_KITCHEN,
};
