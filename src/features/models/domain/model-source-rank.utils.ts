import { rankByQuality } from './home-model-filters.utils';
import type { ModelHit } from './model-source.model';

/**
 * The order of a merged search: text relevance first (the typed words in the title or tags: an exact word beats a prefix, a prefix beats a part of a
 * word, a hit that matches nowhere because the library searched loosely goes last), then the quality score, then round robin over the libraries inside
 * each relevance band, so one library cannot fill the grid and a typed "chair" does not list a sofa first.
 */

const words = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 1);

/** "chairs" and "chair" are the same word here. */
const stem = (w: string): string => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);

function wordPoints(word: string, title: string[], tags: string[]): number {
  const w = stem(word);
  const t = title.map(stem);
  if (t.includes(w)) return 4;
  if (t.some((x) => x.startsWith(w))) return 3;
  if (t.some((x) => x.includes(w))) return 2;
  const g = tags.map(stem);
  if (g.includes(w)) return 1.5;
  if (g.some((x) => x.includes(w))) return 1;
  return 0;
}

/** 0 to 4: the mean points of the typed words; 0 when nothing was typed or nothing matches. A word that matches nothing pulls the mean down. */
export function relevance(hit: Pick<ModelHit, 'name' | 'tags'>, typed: string): number {
  const asked = words(typed);
  if (!asked.length) return 0;
  const title = words(hit.name);
  const tags = hit.tags.flatMap(words);
  return asked.reduce((sum, w) => sum + wordPoints(w, title, tags), 0) / asked.length;
}

/** Hits scored and ordered as described above; `typed` is the words the owner typed (empty for a chip alone). */
export function rankMerged(hits: readonly ModelHit[], typed: string): ModelHit[] {
  const scored = rankByQuality(hits).map((h) => ({ h, band: Math.round(relevance(h, typed) * 2) }));
  const bands = new Map<number, ModelHit[]>();
  for (const { h, band } of scored) bands.set(band, [...(bands.get(band) ?? []), h]); // each list is already best score first
  const out: ModelHit[] = [];
  for (const band of [...bands.keys()].sort((a, b) => b - a)) {
    const byLibrary = new Map<string, ModelHit[]>();
    for (const h of bands.get(band) ?? [])
      byLibrary.set(h.source, [...(byLibrary.get(h.source) ?? []), h]);
    // libraries take turns, the one whose best hit scores highest goes first in each round
    const queues = [...byLibrary.values()].sort((a, b) => (b[0].score ?? 0) - (a[0].score ?? 0));
    for (let i = 0; queues.some((q) => i < q.length); i++)
      for (const q of queues) if (i < q.length) out.push(q[i]);
  }
  return out;
}
