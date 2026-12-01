import type { Def } from './catalog.utils';
import { ITEMS_TECH_DESK } from './catalog-items-tech-desk.utils';
import { ITEMS_TECH_GADGETS } from './catalog-items-tech-gadgets.utils';
import { ITEMS_TECH_GAMING } from './catalog-items-tech-gaming.utils';
import { ITEMS_TECH_HIFI } from './catalog-items-tech-hifi.utils';
import { ITEMS_TECH_LAPTOPS } from './catalog-items-tech-laptops.utils';
import { ITEMS_TECH_MONITORS } from './catalog-items-tech-monitors.utils';
import { ITEMS_TECH_PCS } from './catalog-items-tech-pcs.utils';
import { ITEMS_TECH_SPEAKERS } from './catalog-items-tech-speakers.utils';
import { ITEMS_TECH_TV } from './catalog-items-tech-tv.utils';

/** Consumer electronics and desk gadgets, each its own item: monitors, laptops, PCs, input gear, speakers, hi-fi, TVs on feet, projectors, gaming gear. */
export const ITEMS_TECH: Record<string, Def> = {
  ...ITEMS_TECH_MONITORS,
  ...ITEMS_TECH_LAPTOPS,
  ...ITEMS_TECH_PCS,
  ...ITEMS_TECH_DESK,
  ...ITEMS_TECH_GADGETS,
  ...ITEMS_TECH_SPEAKERS,
  ...ITEMS_TECH_HIFI,
  ...ITEMS_TECH_TV,
  ...ITEMS_TECH_GAMING,
};
