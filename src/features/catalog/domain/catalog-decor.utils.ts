import type { Def } from './catalog.utils';
import { BATH } from './decor/bath.utils';
import { BEDROOM } from './decor/bedroom.utils';
import { FUN } from './decor/fun.utils';
import { HOME } from './decor/home.utils';
import { KITCHEN } from './decor/kitchen.utils';
import { onSlab } from './decor/kit.utils';
import { LIGHTS } from './decor/lights.utils';
import { PLANTS } from './decor/plants.utils';
import { SEATING } from './decor/seating.utils';
import { STORAGE } from './decor/storage.utils';
import { TABLES } from './decor/tables.utils';
import { WALLS } from './decor/walls.utils';

const FLAT = 0.05; // src/features/plan-editor/domain/placement.utils.ts FLAT_MAX_H: pieces this low are placed as flat (rugs, mats, strips)

// Furniture, lighting and decoration for any style of home. Every id starts with "dc_".
// Pieces are built in src/features/catalog/domain/decor/*.ts (shared part helpers in src/features/catalog/domain/decor/kit.utils.ts, conventions as in src/features/catalog/domain/catalog-home-office.utils.ts).
const ALL: Record<string, Def> = {
  ...SEATING,
  ...TABLES,
  ...BEDROOM,
  ...STORAGE,
  ...KITCHEN,
  ...BATH,
  ...LIGHTS,
  ...WALLS,
  ...PLANTS,
  ...HOME,
  ...FUN,
};
// Flat pieces lie on the floor slab instead of sinking into it. Pieces derived by a split (a carcass, a book lifted off a shelf) keep the legacy piece's
// coordinates exactly so a separated plan looks the same: the lifted item perches on whatever is under it, never on the slab.
const derived = new Set(
  Object.values(ALL).flatMap((d) =>
    d.legacy && d.splitInto ? d.splitInto.map((s) => s.kind) : [],
  ),
);
export const DECOR: Record<string, Def> = Object.fromEntries(
  Object.entries(ALL).map(([id, d]) => [id, d.h <= FLAT && !derived.has(id) ? onSlab(d) : d]),
);
