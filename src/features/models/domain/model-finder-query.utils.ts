import { DEFAULT_TRIANGLES, MAX_TRIANGLES, quickFilter } from './home-model-filters.utils';
import type { FinderQuery, HomeFilterId, LicenseChoice } from './model-finder.model';
import type { ModelHit, SourceChoice } from './model-source.model';

/** What the finder's controls hold: the words as typed (the search waits for a pause), the chip, the options. */
export type FinderFilters = {
  source: SourceChoice;
  q: string;
  filter?: HomeFilterId;
  license: LicenseChoice;
  maxTriangles: number;
  pbr: boolean;
};

export const DEFAULT_FINDER_FILTERS: FinderFilters = {
  source: 'all',
  q: '',
  license: 'all',
  maxTriangles: DEFAULT_TRIANGLES,
  pbr: false,
};

/** The controls a chip sets: the chip, and the triangle cap that chip starts with (a curtain is dense cloth), else the cap stays as it is. */
export const chipFilters = (
  filter: HomeFilterId | undefined,
): Pick<FinderFilters, 'filter'> & Partial<Pick<FinderFilters, 'maxTriangles'>> => {
  const cap = filter && quickFilter(filter).maxTriangles;
  return { filter, ...(cap ? { maxTriangles: cap } : {}) };
};

export const LICENSE_OPTIONS: readonly { id: LicenseChoice; label: string }[] = [
  { id: 'all', label: 'Any free licence' },
  { id: 'cc0', label: 'CC0 only' },
  { id: 'cc0-by', label: 'CC0 and CC BY' },
];

export const TRIANGLE_OPTIONS: readonly { value: number; label: string }[] = [
  { value: 5_000, label: 'Up to 5k triangles' },
  { value: 10_000, label: 'Up to 10k triangles' },
  { value: DEFAULT_TRIANGLES, label: 'Up to 30k triangles' },
  { value: 100_000, label: 'Up to 100k triangles' },
  { value: MAX_TRIANGLES, label: 'Up to 200k triangles' },
];

/** Same rule as the server (`parseFinderQuery`): a chip, or at least two letters. Anything less would only come back as a refusal. */
export const isSearchable = (f: Pick<FinderFilters, 'q' | 'filter'>): boolean =>
  f.filter !== undefined || f.q.replace(/[^\p{L}]/gu, '').length >= 2;

/** The request of the current controls (and of the next page when `cursor` is set). */
export function toFinderQuery(f: FinderFilters, cursor?: string): FinderQuery {
  const q: FinderQuery = {
    source: f.source,
    q: f.q.trim(),
    license: f.license,
    maxTriangles: f.maxTriangles,
    pbr: f.pbr,
  };
  if (f.filter) q.filter = f.filter;
  if (cursor) q.cursor = cursor;
  return q;
}

/** The query string of `GET /api/models/search`: `scope=home` always, the rest only when it says something. */
export function finderSearchParams(query: FinderQuery): URLSearchParams {
  const p = new URLSearchParams({ scope: 'home', source: query.source });
  if (query.q) p.set('q', query.q);
  if (query.filter) p.set('filter', query.filter);
  p.set('lic', query.license);
  p.set('maxTris', String(query.maxTriangles));
  if (query.pbr) p.set('pbr', '1');
  if (query.cursor) p.set('cursor', query.cursor);
  return p;
}

/** Two libraries can use the same id: a model is told apart by its library and its id. */
export const hitKey = (h: Pick<ModelHit, 'source' | 'uid'>): string => `${h.source}:${h.uid}`;

/** The next page after the ones shown: a model that moved between pages is listed once. */
export function mergeHits(shown: readonly ModelHit[], page: readonly ModelHit[]): ModelHit[] {
  const seen = new Set(shown.map(hitKey));
  return [...shown, ...page.filter((h) => !seen.has(hitKey(h)))];
}
