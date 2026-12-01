import type { SplitSpec } from './catalog-split-kit.utils';
import { KITCHEN_DECOR_SPLITS } from './catalog-splits-kitchen-decor.utils';
import { SHELF_SPLITS } from './catalog-splits-shelves.utils';
import { TABLES_SPLITS } from './catalog-splits-tables.utils';

/** Everything of the storage, tables and decor kitchen records (decor/storage, decor/tables, decor/kitchen); each record applies only its own list. */
export const STORAGE_SPLITS: SplitSpec[] = [
  ...SHELF_SPLITS,
  ...TABLES_SPLITS,
  ...KITCHEN_DECOR_SPLITS,
];
