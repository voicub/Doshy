import { PiecesFileError } from '@/features/plans/application/plan-file.service';

/** What a person reads when a 3D model could not be read or kept. */
export const MODEL_READ_PROBLEM =
  'This file could not be read as a 3D model. Try another .glb or .gltf file.';
export const MODEL_LOAD_PROBLEM =
  'The model file for this piece could not be loaded. You can still rename it.';

/** The sentence for a failed "keep the model". `IModelStore.put` throws Errors written for people (too big, no room, server unreachable); any other value gets `fallback`. */
export function keepProblem(e: unknown): string {
  return e instanceof Error && e.message ? e.message : 'The model could not be kept.';
}

/** The sentence for a failed "import pieces" file: our own wording for a file with no pieces, else a plain one. Never a parser's raw text. */
export function piecesFileProblem(e: unknown): string {
  if (e instanceof PiecesFileError) return e.message;
  return e instanceof SyntaxError
    ? 'This file is not a Doshy plan or pieces file.'
    : 'This file could not be imported.';
}
