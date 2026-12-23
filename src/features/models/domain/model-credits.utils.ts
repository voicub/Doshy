import type { ModelCredit } from './model-finder.model';
import type { ModelAttribution } from './model-library.model';
import { attributionLine } from './model-license.utils';

/** The line Sketchfab's terms ask for wherever downloaded models are used. */
export const SKETCHFAB_CREDIT = 'Downloadable models are provided by Sketchfab';

/** The credit fields of an attribution (the sentence is rebuilt from them, see `creditLine`). */
export const creditOf = (a: ModelAttribution): ModelCredit => ({
  uid: a.uid,
  name: a.name,
  author: a.author,
  authorUrl: a.authorUrl,
  license: a.license,
  licenseLabel: a.licenseLabel,
  licenseUrl: a.licenseUrl,
  sourceUrl: a.sourceUrl,
});

/** One credit per model (the first seen wins), ordered by name then uid so the list is stable. */
export function mergeCredits(list: ModelCredit[]): ModelCredit[] {
  const byUid = new Map<string, ModelCredit>();
  for (const c of list) if (!byUid.has(c.uid)) byUid.set(c.uid, c);
  return [...byUid.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.uid.localeCompare(b.uid),
  );
}

/** The plain attribution sentence of one credit (same wording as a model's own attribution line). */
export const creditLine = (c: ModelCredit): string => attributionLine(c);

/** The credit lines of a plan export note: the Sketchfab line first, then one line per model; nothing when there are no credits. */
export function creditsText(list: ModelCredit[]): string[] {
  const credits = mergeCredits(list);
  return credits.length ? [SKETCHFAB_CREDIT, ...credits.map(creditLine)] : [];
}
