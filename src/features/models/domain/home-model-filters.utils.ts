import type { FinderQuery, HomeFilterId, LicenseChoice } from './model-finder.model';
import type { LicenseSlug } from './model-library.model';
import { isSearchChoice } from './model-source-info.utils';
import type { ModelHit } from './model-source.model';
import { clean } from './untrusted-json.utils';

/** One quick filter of the finder: the label on the button, the Sketchfab category (public slugs of /v3/categories) and the default search words. */
export type QuickFilter = {
  id: HomeFilterId;
  label: string;
  category: 'architecture' | 'furniture-home' | 'nature-plants';
  terms: string;
  /** The triangle cap the finder starts with when this chip is chosen (cloth is dense): absent = leave the cap as it is. */
  maxTriangles?: number;
};

export const QUICK_FILTERS: readonly QuickFilter[] = [
  { id: 'doors', label: 'Doors', category: 'architecture', terms: 'door' },
  { id: 'windows', label: 'Windows', category: 'architecture', terms: 'window' },
  { id: 'sofas', label: 'Sofas', category: 'furniture-home', terms: 'sofa' },
  { id: 'beds', label: 'Beds', category: 'furniture-home', terms: 'bed' },
  { id: 'tables', label: 'Tables', category: 'furniture-home', terms: 'table' },
  { id: 'chairs', label: 'Chairs', category: 'furniture-home', terms: 'chair' },
  { id: 'kitchen', label: 'Kitchen', category: 'furniture-home', terms: 'kitchen' },
  {
    id: 'lamps',
    label: 'Lamps and lights',
    category: 'furniture-home',
    terms: 'lamp light',
    maxTriangles: 20_000, // a lamp is small: 20k triangles is the lightest band of the quality score
  },
  { id: 'stairs', label: 'Stairs', category: 'architecture', terms: 'stairs' },
  { id: 'plants', label: 'Plants', category: 'nature-plants', terms: 'plant' },
  {
    id: 'curtains',
    label: 'Curtains and drapes',
    category: 'furniture-home',
    terms: 'curtain',
    maxTriangles: 100_000,
  },
];

export const isHomeFilterId = (v: unknown): v is HomeFilterId =>
  QUICK_FILTERS.some((f) => f.id === v);

export const quickFilter = (id: HomeFilterId): QuickFilter =>
  QUICK_FILTERS.find((f) => f.id === id) ?? QUICK_FILTERS[0];

/** Words of a placed piece's label or category, in the order they are tried ("table lamp" is a lamp, "kitchen table" is kitchen). */
const PIECE_WORDS: readonly [HomeFilterId, RegExp][] = [
  ['curtains', /\b(curtain|drape|sheer|blind)s?\b/],
  ['sofas', /\b(sofa|couch|loveseat|settee)s?\b/],
  ['stairs', /\b(stair|stairs|staircase|steps)\b/],
  ['beds', /\b(bed|bunk|crib|cot)s?\b/],
  ['doors', /\b(door|doorway|gate)s?\b/],
  ['windows', /\bwindows?\b/],
  [
    'lamps',
    /\b(lamp|light|lights|lighting|lantern|chandelier|sconce|pendant|candle|candelabra|bollard|fairy|festoon|led strip|spotlight|floodlight)s?\b/,
  ],
  ['kitchen', /\b(kitchen|oven|fridge|refrigerator|sink|stove|cooker|hob|dishwasher)s?\b/],
  ['tables', /\b(table|desk|counter)s?\b/],
  ['chairs', /\b(chair|armchair|stool|bench|seat)s?\b/],
  ['plants', /\b(plant|tree|flower|bush|shrub|palm|fern|pot plant)s?\b/],
];

/** The finder filter that fits a placed catalog piece, from its label and category words; null when none fits (the finder then opens unfiltered). */
export function filterForPiece(label: string, cat?: string): HomeFilterId | null {
  const text = `${label} ${cat ?? ''}`.toLowerCase();
  return PIECE_WORDS.find(([, re]) => re.test(text))?.[0] ?? null;
}

/*
 * Quality score, 0 to 100, so the finder lists models that are light and good looking first. Weights (sum 100):
 *   likes 25 (log scaled, 1000 likes is full), triangles 25 (20k or fewer is best, 100k gets 10, 300k and up 0),
 *   licence 15 (CC0) / 10 (CC BY) / 6 (CC BY-SA), pictures 20 (by biggest side: 1k 20, 2k 14, 4k 6, bigger 0, minus 2
 *   per picture over 4), file size 10 (10 MB or less is best, 60 MB 0), recent publication 5 (2 years full, 5 years half).
 * Unknown numbers (null) get half of their weight: a missing fact is neither good nor bad.
 */
const LIGHT_TRIS = 20_000;
const HEAVY_TRIS = 100_000;
const WORST_TRIS = 300_000;
const LIGHT_FILE = 10 * 1024 * 1024;
const WORST_FILE = 60 * 1024 * 1024;
const FULL_LIKES = 1000;
const YEAR_MS = 365 * 24 * 3600 * 1000;
const LICENSE_POINTS: Record<LicenseSlug, number> = {
  cc0: 15,
  pd: 15,
  by: 10,
  'by-sa': 6,
  other: 3,
};
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function trianglePoints(faces: number): number {
  if (faces <= LIGHT_TRIS) return 25;
  if (faces <= HEAVY_TRIS) return 25 - (15 * (faces - LIGHT_TRIS)) / (HEAVY_TRIS - LIGHT_TRIS);
  return 10 * (1 - clamp01((faces - HEAVY_TRIS) / (WORST_TRIS - HEAVY_TRIS)));
}

function picturePoints(count: number | null, maxSide: number | null): number {
  if (count === 0) return 20;
  if (count === null && maxSide === null) return 10;
  const bySide =
    maxSide === null ? 10 : maxSide <= 1024 ? 20 : maxSide <= 2048 ? 14 : maxSide <= 4096 ? 6 : 0;
  return Math.max(0, bySide - 2 * Math.max(0, (count ?? 0) - 4));
}

function filePoints(bytes: number | null): number {
  if (bytes === null) return 5;
  return 10 * (1 - clamp01((bytes - LIGHT_FILE) / (WORST_FILE - LIGHT_FILE)));
}

function recentPoints(published: string, now: number): number {
  const t = Date.parse(published);
  if (!Number.isFinite(t)) return 2.5;
  const age = now - t;
  return age <= 2 * YEAR_MS ? 5 : age <= 5 * YEAR_MS ? 2.5 : 0;
}

/** The facts of a hit the score reads: a Sketchfab `SearchHit` or any library's `ModelHit` (a null count gets half its weight). */
export type ScoreInput = Pick<
  ModelHit,
  'faces' | 'likes' | 'license' | 'glbBytes' | 'textures' | 'textureMax' | 'published'
>;

/** 0 to 100, higher is better (see the weights above). `now` is only a parameter so tests stay deterministic. */
export function qualityScore(hit: ScoreInput, now = Date.now()): number {
  const likes =
    hit.likes === null
      ? 12.5
      : 25 * clamp01(Math.log10(1 + Math.max(0, hit.likes)) / Math.log10(1 + FULL_LIKES));
  const total =
    likes +
    (hit.faces === null ? 12.5 : trianglePoints(hit.faces)) +
    LICENSE_POINTS[hit.license.slug] +
    picturePoints(hit.textures, hit.textureMax) +
    filePoints(hit.glbBytes) +
    recentPoints(hit.published, now);
  return Math.round(Math.min(100, Math.max(0, total)));
}

/** The hits with `score` set, best first; equal scores keep their incoming order. */
export function rankByQuality<T extends ScoreInput>(
  hits: readonly T[],
  now = Date.now(),
): (T & { score: number })[] {
  return hits
    .map((h, i) => ({ h: { ...h, score: qualityScore(h, now) }, i }))
    .sort((a, b) => b.h.score - a.h.score || a.i - b.i)
    .map((x) => x.h);
}

export const MIN_TRIANGLES = 500;
export const MAX_TRIANGLES = 200_000;
export const DEFAULT_TRIANGLES = 30_000;
const MAX_QUERY = 100;
const LICENSES: readonly LicenseChoice[] = ['all', 'cc0', 'cc0-by'];

/** Whether the licence choice of the finder lets a licence through (public domain counts as CC0; "other" only under "any"). */
export function licenseAllowed(choice: LicenseChoice, slug: LicenseSlug): boolean {
  if (choice === 'all') return true;
  if (slug === 'cc0' || slug === 'pd') return true;
  return choice === 'cc0-by' && slug === 'by';
}

/** The finder query of a request, validated; `{ error }` (a sentence for the owner) when it asks for nothing or something wrong. */
export function parseFinderQuery(sp: URLSearchParams): FinderQuery | { error: string } {
  const q = clean(sp.get('q') ?? '')
    .slice(0, MAX_QUERY)
    .trim();
  const rawFilter = sp.get('filter');
  if (rawFilter && !isHomeFilterId(rawFilter))
    return { error: 'That filter is not one of the finder filters.' };
  const filter = rawFilter && isHomeFilterId(rawFilter) ? rawFilter : undefined;
  if (!filter && q.replace(/[^\p{L}]/gu, '').length < 2)
    return { error: 'Type at least 2 letters or pick a filter to search.' };
  const rawLic = sp.get('lic') ?? 'all';
  const license = LICENSES.find((l) => l === rawLic);
  if (!license) return { error: 'That licence choice is not valid.' };
  const tris = Number(sp.get('maxTris') ?? DEFAULT_TRIANGLES);
  const maxTriangles = Number.isFinite(tris)
    ? Math.min(MAX_TRIANGLES, Math.max(MIN_TRIANGLES, Math.round(tris)))
    : DEFAULT_TRIANGLES;
  const cursor = sp.get('cursor') ?? undefined;
  const rawSource = sp.get('source') ?? 'sketchfab'; // older callers send no source: they meant Sketchfab
  if (!isSearchChoice(rawSource))
    return { error: 'That library is not one the finder can search.' };
  return {
    source: rawSource,
    q,
    filter,
    license,
    maxTriangles,
    pbr: sp.get('pbr') === '1',
    cursor: cursor || undefined,
  };
}
