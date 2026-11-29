import type { BufferGeometry } from 'three';
import { LEVELS, Mesh, TILE, fit, type Level, type SpeciesDef } from './veg-builder.utils';
import { hashStr, rngOf } from '@/core/utils/math-util.utils';
import { GARDEN_SPECIES } from './veg-garden-species.utils';
import { PLANT_SPECIES } from './veg-plants.utils';
import { mixHex, nextSeason, seasonPalette, type Season } from './season.utils';
import type { YearLook } from './season-year.utils';

/**
 * Procedural organic vegetation: trees, shrubs, hedges, grasses and flowers built from tapered branch tubes, noise-displaced
 * clumps and alpha-tested leaf cards, with no model files. Each species has a few seeded variants, cached; the geometry is
 * season-agnostic (colour, leaf cover, snow and wind are decided in the shader, see src/features/vegetation/presentation/foliage-material.utils.ts).
 * Pure (no DOM).
 */
export const VARIANTS = 4;
export {
  KIND,
  TILE,
  tileRect,
  ATLAS_COLS,
  ATLAS_ROWS,
  LEVEL_MULT,
  levelOfFoliage,
  type Level,
} from './veg-builder.utils';
export { LEVELS };
export type { SpeciesDef };

const SPECIES = { ...GARDEN_SPECIES, ...PLANT_SPECIES } satisfies Record<string, SpeciesDef>;

export type Species = keyof typeof SPECIES;
export const SPECIES_IDS = Object.keys(SPECIES) as Species[];
export const speciesDef = (s: Species): SpeciesDef => SPECIES[s];
export const isSpecies = (s: string): s is Species => s in SPECIES;

/** The atlas tile with a species' own leaves, used by the denser foliage levels (see foliage-atlas-trees.utils.ts). */
const SPRIG: Partial<Record<Species, number>> = {
  oak: TILE.oak,
  birch: TILE.birch,
  maple: TILE.maple2,
  linden: TILE.linden,
  willow: TILE.willow,
  poplar: TILE.aspen,
  cypress: TILE.spruce,
  cherry: TILE.cherry,
  apple: TILE.cherry,
  pine: TILE.pine,
  olive: TILE.willow,
  shrub: TILE.boxwood,
  hydrangea: TILE.linden,
  rose: TILE.cherry,
  bush_pink: TILE.cherry,
  bush_yellow: TILE.birch,
};

/** How many times today's lawn detail (blade tufts, flowers, clover, litter) the grass knob (src/core/lib/quality.store.ts) asks for: 0.4 at Eco, 1 at Light, up to 7 at Ultra. */
export const lawnDensity = (grass: number) =>
  Math.min(7, grass <= 0.5 ? Math.max(0.25, grass * 2) : 1 + (grass - 0.5) * 3.5);

const cache = new Map<string, BufferGeometry>();

/** One plant standing somewhere: what the garden layout produces and FoliageInstances draws. */
export type Placement = {
  species: Species;
  variant: number;
  /** 1 = the cheaper geometry for far trees */
  lod?: 0 | 1;
  x: number;
  y: number;
  z: number;
  yaw: number;
  sx: number;
  sy: number;
  sz: number;
  /** random 0..1 per instance: wind phase, how early its leaves go, stiffness, lean */
  rand: [number, number, number, number];
  /** colour multiplier (1 = as built) */
  tone?: number;
};

/**
 * The geometry of one species variant (cached and shared: never mutate or dispose it). Natural size, base at y = 0, centred in x/z.
 * `lod` 1 is the cheaper version for trees far from the camera. `level` is the foliage density level of the quality tier (0 = the original look,
 * see LEVEL_MULT); far trees never go above level 1.
 */
export function buildVegetation(
  species: Species,
  variant = 0,
  lod: 0 | 1 = 0,
  level: Level = 0,
): BufferGeometry {
  const lv = (lod ? Math.min(level, 1) : level) as Level;
  const key = `${species}:${variant % VARIANTS}:${lod}:${lv}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const def: SpeciesDef = SPECIES[species];
  const m = new Mesh();
  m.level = lv;
  m.sprig = SPRIG[species];
  def.build(m, rngOf(hashStr(species) + (variant % VARIANTS) * 7919 + 13), lod ? 0.55 : 1, lv);
  const g = m.toGeometry();
  fit(g, def.size);
  cache.set(key, g);
  return g;
}

export const triangleCount = (g: BufferGeometry) =>
  (g.index ? g.index.count : g.getAttribute('position').count) / 3;

// ---------------------------------------------------------------- seasonal look

/** What the foliage shader needs for a season blend: colours as #rrggbb, scalars 0..1. */
export type FoliageLook = {
  leaf: [string, string, string];
  conifer: [string, string, string];
  grass: [string, string, string];
  flowers: [string, string, string, string];
  litter: [string, string, string];
  bush: string;
  /** the second leaf colour of shrubs on the denser tiers */
  bushAlt: string;
  hedge: string;
  /** share of deciduous canopy in leaf (0 bare .. 1 full) */
  leafy: number;
  /** lawn flowers, shrub blooms */
  bloom: number;
  /** spring blossom on fruit trees */
  blossom: number;
  fruit: number;
  mushrooms: number;
  /** fallen-leaf carpet share (a few in spring and summer, thick in autumn) */
  litterShare: number;
  snow: number;
  /** how thick the lawn's grass tufts stand: 0.55 thin after winter .. 1 */
  growth: number;
};

const LEAF: Record<Season, [string, string, string]> = {
  spring: ['#8fd05c', '#a8dc6a', '#6cbd4a'],
  summer: ['#3d8f34', '#4fa23e', '#2f7a30'],
  autumn: ['#d9902b', '#c4521f', '#e6b73a'],
  winter: ['#5a4a40', '#4a3f38', '#6a5a50'],
};
const CONIFER: Record<Season, [string, string, string]> = {
  spring: ['#3a7a4a', '#2f6c42', '#468456'],
  summer: ['#2c6244', '#235639', '#35704f'],
  autumn: ['#2a5a3c', '#215036', '#316546'],
  winter: ['#26503c', '#1c4430', '#2e5c44'],
};
/** The second leaf colour of shrubs (denser tiers only): shrubs are not one flat hue, in autumn some of their leaves turn rust. */
const BUSH_ALT: Record<Season, string> = {
  spring: '#9cd05a',
  summer: '#4f9a3a',
  autumn: '#cf6a28',
  winter: '#5f7f5e',
};
const mixList = <T extends string[]>(a: T, b: T, t: number) =>
  a.map((c, i) => mixHex(c, b[i], t)) as T;

/** The foliage look of `season` cross-faded `mix` of the way to the next season; `snow` is how much of winter lies as snow (see seasonPalette). */
export function foliageLook(season: Season, mix: number, snow = 1): FoliageLook {
  const p = seasonPalette(season, mix, snow);
  const nx = nextSeason(season);
  const w = (s: Season) => (s === season ? 1 - mix : 0) + (s === nx ? mix : 0);
  return {
    leaf: mixList(LEAF[season], LEAF[nx], mix),
    conifer: mixList(CONIFER[season], CONIFER[nx], mix),
    grass: p.grass,
    flowers: p.flowers,
    litter: p.leaf,
    bush: p.bush,
    bushAlt: mixHex(BUSH_ALT[season], BUSH_ALT[nx], mix),
    hedge: p.hedge,
    leafy: p.leafy,
    bloom: p.bloom,
    blossom: w('spring'),
    fruit: 0.55 * w('summer') + w('autumn'),
    mushrooms: p.mushrooms,
    litterShare: 0.03 + 0.97 * p.mushrooms,
    snow: p.snow,
    growth: 1,
  };
}

/**
 * The foliage look of a day of the year (see src/features/vegetation/domain/season-year.utils.ts), by foliage level (levelOfFoliage): level 0 (Eco, Light) changes tints only, the
 * canopy is in leaf or bare; level 1 (Balanced) thins and fills the canopy leaf by leaf; level 2 and up (Detailed, Ultra) add blossom for the few
 * weeks it is out and the leaves piling up on the ground. The lower levels keep the four-step garden's blossom and leaf litter.
 */
export function foliageLookAt(y: YearLook, level: Level): FoliageLook {
  const look = foliageLook(y.palette.season, y.palette.mix, y.snow);
  const leaf = mixList(LEAF[y.leaf.season], LEAF[y.leaf.next], y.leaf.mix);
  const detailed = level >= 2;
  // fallen leaves start the colour of the tree's and go brown with age; snow buries most of them
  const litter = mixList(LEAF.autumn, LEAF.winter, y.pileAge);
  return {
    ...look,
    leaf,
    leafy: level >= 1 ? y.leafy : y.leafy >= 0.5 ? 1 : 0,
    blossom: detailed ? y.blossom : look.blossom,
    litter: detailed ? litter : look.litter,
    litterShare: detailed ? 0.03 + 0.97 * y.pile * (1 - 0.8 * y.snow) : look.litterShare,
    growth: level >= 1 ? y.growth : 1,
  };
}
