import type { SplitSpec } from './catalog-split-kit.utils';
import { APPLIANCE_SPLITS } from './catalog-splits-appliances.utils';
import { BATH_SPLITS } from './catalog-splits-bath.utils';
import { BEDROOM_SPLITS } from './catalog-splits-bedroom.utils';
import { DECOR_SPLITS } from './catalog-splits-decor.utils';
import { LIVING_SPLITS } from './catalog-splits-living.utils';
import { OFFICE_SPLITS } from './catalog-splits-office.utils';
import { OUTDOOR_SPLITS } from './catalog-splits-outdoor.utils';
import { STORAGE_SPLITS } from './catalog-splits-storage.utils';

/** Every derived split (a composite piece, its empty carcass and the things lifted off it); the catalog files apply their own, this list is for tests and docs. */
export const ALL_SPLITS: SplitSpec[] = [
  ...BEDROOM_SPLITS,
  ...LIVING_SPLITS,
  ...STORAGE_SPLITS,
  ...DECOR_SPLITS,
  ...OFFICE_SPLITS,
  ...BATH_SPLITS,
  ...OUTDOOR_SPLITS,
  ...APPLIANCE_SPLITS,
];
