/** A refusal of the real-model import, with a code the screens act on (`needs_token`, `rate_limited`, `offline`, `invalid_model`, ...) and, for a missing token, the steps to fix it. */
export class FinderError extends Error {
  code: string;
  steps?: string[];
  /** The raw runtime message behind a failure we could only describe in general words: for a closed "Details" disclosure, never shown as the sentence. */
  detail?: string;
  constructor(code: string, message: string, steps?: string[], detail?: string) {
    super(message);
    this.code = code;
    this.steps = steps;
    this.detail = detail;
  }
}
