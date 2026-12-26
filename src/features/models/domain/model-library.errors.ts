import type { ErrorCode, Failure } from './model-library.model';

const STATUS: Record<ErrorCode, number> = {
  needs_token: 401,
  needs_key: 401,
  bad_request: 400,
  rate_limited: 429,
  not_allowed: 403,
  too_big: 413,
  invalid_model: 422,
  no_match: 404,
  upstream: 502,
  offline: 502,
};

export const TOKEN_STEPS = [
  'Create a free Sketchfab account (sketchfab.com).',
  'Open sketchfab.com/settings/password and copy your API token.',
  'Add SKETCHFAB_TOKEN=your-token to the .env.local file next to package.json.',
  'Restart the dev server, then press the button again.',
];

export const fail = (code: ErrorCode, message: string, steps?: string[]): Failure => ({
  status: STATUS[code],
  error: steps ? { code, message, steps } : { code, message },
});

export const needsToken = (): Failure =>
  fail('needs_token', 'Downloading models needs your own free Sketchfab API token.', TOKEN_STEPS);

/** A source that needs a key and has none: the steps are the ones of its `SourceInfo.key`. */
export const needsKey = (label: string, steps: readonly string[]): Failure =>
  fail('needs_key', `${label} needs your own free key before it can be used here.`, [...steps]);

/** A refusal thrown while a download or a file is being read; the gateway turns it into a `Failure`. */
export class ModelError extends Error {
  code: ErrorCode;
  steps?: string[];
  constructor(code: ErrorCode, message: string, steps?: string[]) {
    super(message);
    this.code = code;
    this.steps = steps;
  }
}

/** The file is not a usable 3D model. */
export const bad = (message = 'This file is not a valid 3D model.') =>
  new ModelError('invalid_model', message);
