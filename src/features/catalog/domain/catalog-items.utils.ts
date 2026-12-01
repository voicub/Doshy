import type { Def } from './catalog.utils';
import { ITEMS_DECOR } from './catalog-items-decor.utils';
import { ITEMS_PRINTERS } from './catalog-items-printers.utils';
import { ITEMS_SOFT } from './catalog-items-soft.utils';
import { ITEMS_TECH } from './catalog-items-tech.utils';

/**
 * Standalone things: pillows, throws, books, vases, monitors, 3D printers and the like. Each is its own catalog item with no furniture around it,
 * so it can stand on the floor or on any counter, desk, shelf, bed or sofa (any elevation and rotation). Every id starts with "it_".
 * Furniture is sold empty (bed frame, sofa, shelf, desk, TV unit); the composites that came with these things baked in are `legacy` kinds with a
 * `splitInto` recipe (catalog-split-kit.utils.ts).
 */
export const ITEMS: Record<string, Def> = {
  ...ITEMS_SOFT,
  ...ITEMS_DECOR,
  ...ITEMS_TECH,
  ...ITEMS_PRINTERS,
};
