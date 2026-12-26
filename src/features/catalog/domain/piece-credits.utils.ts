import type { CustomPiece, ModelPieceSource, PieceSource } from './custom-catalog.utils';
import type { ModelCredit } from '@/features/models/domain/model-finder.model';
import type { ModelAttribution } from '@/features/models/domain/model-library.model';
import { creditsText } from '@/features/models/domain/model-credits.utils';
import { LICENSE_LABELS, LICENSE_URLS } from '@/features/models/domain/model-license.utils';
import { PH_SITE } from '@/features/polyhaven/domain/polyhaven.utils';
import { creditsOf } from '@/features/polyhaven/domain/polyhaven-piece.utils';

/** The model's own page on Sketchfab (the part before the uid is only decoration; Sketchfab finds the model by the uid). */
export const sketchfabLink = (uid: string): string => `https://sketchfab.com/3d-models/x-${uid}`;

/** What a piece keeps of a downloaded model's attribution, whichever library it came from (`cleanPiece` checks it again when the piece is stored). */
export function pieceSourceOf(a: ModelAttribution): PieceSource {
  const authors = a.author ? { authors: a.author } : {};
  if (a.source === 'polyhaven') return { type: 'polyhaven', id: a.uid, name: a.name, ...authors };
  const base = {
    id: a.uid,
    name: a.name,
    ...authors,
    ...(a.authorUrl ? { authorUrl: a.authorUrl } : {}),
    license: a.license,
  };
  if (a.source === 'sketchfab') return { type: 'sketchfab', ...base };
  return {
    type: a.source,
    ...base,
    ...(a.licenseLabel ? { licenseLabel: a.licenseLabel } : {}),
    ...(a.licenseUrl ? { licenseUrl: a.licenseUrl } : {}),
    ...(a.sourceUrl ? { url: a.sourceUrl } : {}),
  };
}

const pageOf = (s: ModelPieceSource): string =>
  s.type === 'polypizza'
    ? `https://poly.pizza/m/${s.id}`
    : (s.url ?? (s.type === 'url' ? s.id : ''));

function creditOfSource(s: Exclude<PieceSource, { type: 'polyhaven' }>): ModelCredit {
  const own = s.type === 'sketchfab';
  return {
    source: s.type,
    uid: s.id,
    name: s.name,
    author: s.authors || (s.type === 'file' ? 'Me' : 'Unknown'),
    authorUrl: s.authorUrl ?? '',
    license: s.license,
    licenseLabel: (!own && s.licenseLabel) || LICENSE_LABELS[s.license],
    licenseUrl: (!own && s.licenseUrl) || LICENSE_URLS[s.license],
    sourceUrl: own ? sketchfabLink(s.id) : pageOf(s),
  };
}

/**
 * The models of a list of pieces from every library except Poly Haven (that one keeps its own list, `creditsOf` in polyhaven-piece.utils.ts),
 * one credit per model (the same model used by two pieces is credited once), in first-use order.
 */
export function modelCreditsOf(pieces: readonly Pick<CustomPiece, 'source'>[]): ModelCredit[] {
  const seen = new Map<string, ModelCredit>();
  for (const { source } of pieces) {
    if (!source || source.type === 'polyhaven') continue;
    const key = `${source.type}:${source.id}`;
    if (!seen.has(key)) seen.set(key, creditOfSource(source));
  }
  return [...seen.values()];
}

/** The readable credit lines a plan file carries: every library but Poly Haven (see `creditsText`), then one Poly Haven line when the plan uses it. */
export function planCreditLines(pieces: readonly Pick<CustomPiece, 'source'>[]): string[] {
  const lines = creditsText(modelCreditsOf(pieces));
  return creditsOf(pieces).length
    ? [...lines, `3D assets from Poly Haven (${PH_SITE}), free and CC0.`]
    : lines;
}
