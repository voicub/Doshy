import type { Def } from "./catalog";
import { BATH } from "./decor/bath";
import { BEDROOM } from "./decor/bedroom";
import { FUN } from "./decor/fun";
import { HOME } from "./decor/home";
import { KITCHEN } from "./decor/kitchen";
import { onSlab } from "./decor/kit";
import { LIGHTS } from "./decor/lights";
import { PLANTS } from "./decor/plants";
import { SEATING } from "./decor/seating";
import { STORAGE } from "./decor/storage";
import { TABLES } from "./decor/tables";
import { WALLS } from "./decor/walls";

const FLAT = 0.05; // src/lib/placement.ts FLAT_MAX_H: pieces this low are placed as flat (rugs, mats, strips)

// Furniture, lighting and decoration for any style of home. Every id starts with "dc_".
// Pieces are built in src/lib/decor/*.ts (shared part helpers in src/lib/decor/kit.ts, conventions as in src/lib/catalog.home-office.ts).
const ALL: Record<string, Def> = { ...SEATING, ...TABLES, ...BEDROOM, ...STORAGE, ...KITCHEN, ...BATH, ...LIGHTS, ...WALLS, ...PLANTS, ...HOME, ...FUN };
// flat pieces lie on the floor slab instead of sinking into it
export const DECOR: Record<string, Def> = Object.fromEntries(Object.entries(ALL).map(([id, d]) => [id, d.h <= FLAT ? onSlab(d) : d]));
