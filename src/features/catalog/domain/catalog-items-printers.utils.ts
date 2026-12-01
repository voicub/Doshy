import type { Def } from './catalog.utils';
import { ACCESSORIES } from './catalog-items-printers-accessories.utils';
import { BEDSLINGERS } from './catalog-items-printers-bedslinger.utils';
import { COREXY } from './catalog-items-printers-corexy.utils';
import { LARGE } from './catalog-items-printers-large.utils';
import { PRINTS } from './catalog-items-printers-prints.utils';
import { PRUSA } from './catalog-items-printers-prusa.utils';
import { RESIN } from './catalog-items-printers-resin.utils';
import { SPOOLS } from './catalog-items-printers-spools.utils';

/** 3D printers (FDM, CoreXY, resin), their accessories (feeder, spools, holder, dry box) and small printed objects; each its own freely placeable item. */
export const ITEMS_PRINTERS: Record<string, Def> = {
  ...BEDSLINGERS,
  ...PRUSA,
  ...COREXY,
  ...LARGE,
  ...RESIN,
  ...ACCESSORIES,
  ...SPOOLS,
  ...PRINTS,
};
