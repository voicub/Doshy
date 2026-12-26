import type { HomeFilterId } from './model-finder.model';
import type { ModelSourceId } from './model-source.model';

/**
 * How a quick filter chip (Doors, Sofas, ...) is searched at each library that is not Sketchfab (Sketchfab keeps `QUICK_FILTERS` in
 * `home-model-filters.utils.ts`). `terms` are alternative search words (a hit matches any; a library that takes one word per request is asked
 * once per term, at most `MAX_TERMS`); `category` is the library's own category (Poly Haven: a category name; Poly Pizza: its category number,
 * "Furniture & Decor" is 4, "Buildings" 8, "Nature" 6) and narrows the terms. A library with no entry for a chip (or a chip with no terms and no
 * category) is searched by the typed words only, and a chip alone finds nothing there. The table is documented in docs/model-sources.md.
 */
export type SourceFilter = { category?: string | number; terms: readonly string[] };

export const MAX_TERMS = 2;

type FilterTable = Partial<Record<HomeFilterId, SourceFilter>>;

const POLYHAVEN: FilterTable = {
  doors: { terms: ['door'] },
  windows: { terms: ['window'] },
  sofas: { category: 'seating', terms: ['sofa', 'couch'] },
  beds: { terms: ['bed'] },
  tables: { category: 'table', terms: [] },
  chairs: { category: 'seating', terms: [] },
  kitchen: { terms: ['kitchen', 'stove', 'fridge', 'oven', 'sink'] },
  lamps: { category: 'lighting', terms: [] },
  stairs: { terms: ['stairs', 'staircase', 'ladder'] },
  plants: { category: 'plants', terms: [] },
  curtains: { terms: ['curtain', 'drape'] },
};

const POLYPIZZA: FilterTable = {
  doors: { terms: ['door'] },
  windows: { terms: ['window'] },
  sofas: { category: 4, terms: ['sofa', 'couch'] },
  beds: { category: 4, terms: ['bed'] },
  tables: { category: 4, terms: ['table'] },
  chairs: { category: 4, terms: ['chair'] },
  kitchen: { category: 4, terms: ['kitchen'] },
  lamps: { category: 4, terms: ['lamp', 'light'] },
  stairs: { terms: ['stairs'] },
  plants: { category: 6, terms: ['plant'] },
  curtains: { terms: ['curtain'] },
};

const SMITHSONIAN: FilterTable = {
  doors: { terms: ['door'] },
  windows: { terms: ['window'] },
  sofas: { terms: ['sofa', 'settee'] },
  beds: { terms: ['bed'] },
  tables: { terms: ['table'] },
  chairs: { terms: ['chair'] },
  kitchen: { terms: ['kitchen'] },
  lamps: { terms: ['lamp', 'lantern'] },
  stairs: { terms: ['stair'] },
  plants: { terms: ['plant', 'flower'] },
  curtains: { terms: ['curtain'] },
};

const KHRONOS: FilterTable = {
  sofas: { terms: ['sofa', 'couch'] },
  chairs: { terms: ['chair'] },
  tables: { terms: ['table'] },
  lamps: { terms: ['lamp', 'lantern', 'light'] },
  plants: { terms: ['plant', 'flower', 'vase'] },
  kitchen: { terms: ['bottle', 'kitchen'] },
};

const TABLES: Partial<Record<ModelSourceId, FilterTable>> = {
  polyhaven: POLYHAVEN,
  polypizza: POLYPIZZA,
  smithsonian: SMITHSONIAN,
  khronos: KHRONOS,
};

/** The mapping of a chip at a library, or undefined when that library has none (typed words only). */
export const sourceFilter = (
  source: ModelSourceId,
  filter: HomeFilterId | undefined,
): SourceFilter | undefined => (filter ? TABLES[source]?.[filter] : undefined);
