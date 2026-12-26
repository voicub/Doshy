import { fail } from './model-library.errors';
import type { Failure } from './model-library.model';
import type { FinderQuery } from './model-finder.model';
import { licenseAllowed } from './home-model-filters.utils';
import { rankMerged } from './model-source-rank.utils';
import type { IModelSource } from './model.source.interface';
import type { ModelHit, SourcePage, SourceQuery, SourceReport } from './model-source.model';

/** How long one library gets to answer a search before the others' results are shown without it. */
export const SOURCE_TIMEOUT_MS = 8000;

/**
 * Asks one source under its own timeout. The signal is aborted at the deadline, and the call is also raced against it, so a source that ignores the
 * signal is still cut off. A throw or a timeout becomes an `upstream` Failure (never the thrown text, which could carry an address).
 */
export async function askSource(
  source: IModelSource,
  query: SourceQuery,
  ms = SOURCE_TIMEOUT_MS,
): Promise<SourcePage | Failure> {
  const controller = new AbortController();
  let stop = () => {};
  const deadline = new Promise<Failure>((resolve) => {
    const timer = setTimeout(() => {
      controller.abort();
      resolve(fail('upstream', `${source.label} took too long to answer.`));
    }, ms);
    stop = () => clearTimeout(timer);
  });
  try {
    return await Promise.race([source.search(query, controller.signal), deadline]);
  } catch {
    return fail('upstream', `${source.label} did not answer. Try again in a minute.`);
  } finally {
    stop();
  }
}

/** What a source gets: the typed words and the finder's choices, with its own page link. */
export const sourceQueryOf = (q: FinderQuery, cursor: string | undefined): SourceQuery => ({
  text: q.q,
  filter: q.filter,
  license: q.license,
  maxTriangles: q.maxTriangles,
  pbr: q.pbr,
  cursor,
});

/** The hits the finder's licence choice and triangle ceiling let through (a hit whose size is unknown stays). */
export const allowedHits = (hits: readonly ModelHit[], q: FinderQuery): ModelHit[] =>
  hits
    .filter((h) => licenseAllowed(q.license, h.license.slug) && !isHeavy(h, q))
    .map((h) => (isOver(h, q) ? { ...h, large: true as const } : h));

const isOver = (h: ModelHit, q: FinderQuery) => h.faces !== null && h.faces > q.maxTriangles;
/** The Smithsonian only has big scans: its hits are never hidden for size (the card says the optimiser will shrink them), the ceiling stays for everyone else. */
const isHeavy = (h: ModelHit, q: FinderQuery) => h.source !== 'smithsonian' && isOver(h, q);

export type SourceAnswer = { source: IModelSource; result: SourcePage | Failure };

/** The merged reply of what the sources answered: hits scored and sorted best first, one report per source, and the page links of those with more. */
export function mergeAnswers(answers: readonly SourceAnswer[], q: FinderQuery) {
  const reports: SourceReport[] = [];
  const kept: ModelHit[] = [];
  const cursors: Record<string, string> = {};
  for (const { source, result } of answers) {
    if ('error' in result) {
      reports.push({
        id: source.id,
        count: 0,
        hidden: 0,
        more: false,
        error: { code: result.error.code, message: result.error.message },
      });
      continue;
    }
    const hits = allowedHits(result.hits, q);
    const heavy = result.hits.filter(
      (h) => licenseAllowed(q.license, h.license.slug) && isHeavy(h, q),
    ).length;
    kept.push(...hits);
    if (result.next) cursors[source.id] = result.next;
    reports.push({
      id: source.id,
      count: hits.length,
      hidden: result.hidden,
      more: result.next !== null,
      ...(heavy ? { heavy } : {}),
    });
  }
  return { hits: rankMerged(kept, q.q), reports, cursors };
}
