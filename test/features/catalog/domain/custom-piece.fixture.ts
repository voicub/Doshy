import { pieceFromParts, type CustomPiece } from '@/features/catalog/domain/custom-catalog.utils';

/** A small valid built piece; `kind` makes two of them distinct. */
export function makeCustomPiece(
  kind = 'my_side-table_ab12',
  overrides: Partial<CustomPiece> = {},
): CustomPiece {
  const piece = pieceFromParts(
    { name: 'Side table', parts: [{ p: [0, 0.3, 0], s: [0.6, 0.6, 0.6], c: '#aabbcc' }] },
    kind,
    1,
  );
  if (!piece) throw new Error('fixture piece is invalid');
  return { ...piece, ...overrides };
}

/** A 3D model piece (stand-in box plus the model reference). */
export function makeModelPiece(kind: string, modelId: string): CustomPiece {
  return makeCustomPiece(kind, { model: { id: modelId, ext: 'glb', bytes: 10 }, name: 'Model' });
}
