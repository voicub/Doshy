/** A refusal of the real-model import, with a code the screens act on (`needs_token`, `rate_limited`, `offline`, `invalid_model`, ...) and, for a missing token, the steps to fix it. */
export class FinderError extends Error {
  code: string;
  steps?: string[];
  constructor(code: string, message: string, steps?: string[]) {
    super(message);
    this.code = code;
    this.steps = steps;
  }
}
