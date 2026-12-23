import type { CustomPiece, SketchfabSource } from './custom-catalog.utils';
import type { ModelCredit } from '@/features/models/domain/model-finder.model';
import type { ModelAttribution } from '@/features/models/domain/model-library.model';
import { LICENSE_LABELS, LICENSE_URLS } from '@/features/models/domain/model-license.utils';

/** The model's own page on Sketchfab (the part before the uid is only decoration; Sketchfab finds the model by the uid). */
export const sketchfabLink = (uid: string): string => `https://sketchfab.com/3d-models/x-${uid}`;

/** What a piece keeps of a downloaded model's attribution (`cleanPiece` checks it again when the piece is stored). */
export const sketchfabSourceOf = (a: ModelAttribution): SketchfabSource => ({
  type: 'sketchfab',
  id: a.uid,
  name: a.name,
  ...(a.author ? { authors: a.author } : {}),
  ...(a.authorUrl ? { authorUrl: a.authorUrl } : {}),
  license: a.license,
});

const creditOfSource = (s: SketchfabSource): ModelCredit => ({
  uid: s.id,
  name: s.name,
  author: s.authors || 'Unknown',
  authorUrl: s.authorUrl ?? '',
  license: s.license,
  licenseLabel: LICENSE_LABELS[s.license],
  licenseUrl: LICENSE_URLS[s.license],
  sourceUrl: sketchfabLink(s.id),
});

/** The Sketchfab models of a list of pieces, one credit per model (the same model used by two pieces is credited once), in first-use order. */
export function sketchfabCreditsOf(pieces: readonly Pick<CustomPiece, 'source'>[]): ModelCredit[] {
  const seen = new Map<string, ModelCredit>();
  for (const { source } of pieces)
    if (source?.type === 'sketchfab' && !seen.has(source.id))
      seen.set(source.id, creditOfSource(source));
  return [...seen.values()];
}
