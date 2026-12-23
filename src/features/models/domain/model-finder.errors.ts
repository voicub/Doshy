import type { ErrorCode } from './model-library.model';

/** A refusal of the model finder: a plain sentence for the owner, the code the screens act on and, for a missing token, the steps to fix it. */
export class ModelFinderError extends Error {
  code: ErrorCode;
  steps?: string[];
  /** The raw runtime message behind a failure we could only describe in general words: for a closed "Details" disclosure, never the sentence. */
  detail?: string;
  constructor(code: ErrorCode, message: string, steps?: string[], detail?: string) {
    super(message);
    this.code = code;
    this.steps = steps;
    this.detail = detail;
  }
}

/** The browser's abort of a cancelled search or download: not an error to show. */
export const isAbort = (e: unknown): boolean => e instanceof Error && e.name === 'AbortError';

/** Any thrown value as a `ModelFinderError` with a sentence fit for the screen (`fallback` when we only know it failed). */
export function finderProblem(e: unknown, fallback: string): ModelFinderError {
  if (e instanceof ModelFinderError) return e;
  return new ModelFinderError(
    'upstream',
    fallback,
    undefined,
    e instanceof Error ? e.message : undefined,
  );
}
