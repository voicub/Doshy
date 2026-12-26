import type { ModelCredit } from './model-finder.model';
import type { ModelAttribution } from './model-library.model';
import { attributionLine } from './model-license.utils';
import { MODEL_SOURCES, sourceInfo } from './model-source-info.utils';

/** The line Sketchfab's terms ask for wherever downloaded models are used. */
export const SKETCHFAB_CREDIT = 'Downloadable models are provided by Sketchfab';

/** The credit fields of an attribution (the sentence is rebuilt from them, see `creditLine`). */
export const creditOf = (a: ModelAttribution): ModelCredit => ({
  source: a.source,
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
  const byModel = new Map<string, ModelCredit>();
  for (const c of list)
    if (!byModel.has(`${c.source}:${c.uid}`)) byModel.set(`${c.source}:${c.uid}`, c);
  return [...byModel.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.uid.localeCompare(b.uid),
  );
}

/** The library named in the line; for a link it is the host of the page the file came from. */
const viaOf = (c: ModelCredit): string => {
  if (c.source === 'file') return ''; // a file from the owner's own computer has no library to thank
  if (c.source !== 'url') return sourceInfo(c.source).label;
  try {
    return new URL(c.sourceUrl).hostname;
  } catch {
    return 'a link';
  }
};

/** The plain attribution sentence of one credit (same wording as a model's own attribution line). */
export const creditLine = (c: ModelCredit): string => attributionLine({ ...c, via: viaOf(c) });

/** The credit lines of a plan export note: the sentence of each library present (the libraries' own wording), then one line per model; nothing when there are no credits. */
export function creditsText(list: ModelCredit[]): string[] {
  const credits = mergeCredits(list);
  const sentences = MODEL_SOURCES.flatMap((s) =>
    s.credit && credits.some((c) => c.source === s.id) ? [s.credit.text] : [],
  );
  return [...sentences, ...credits.map(creditLine)];
}
