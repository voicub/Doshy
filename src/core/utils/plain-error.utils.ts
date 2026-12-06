/**
 * A runtime error message ("fetch failed", "HA_URL / HA_TOKEN not set in .env.local", "HTTP 502") as a sentence a person can act on. The raw text never reaches the screen
 * as the message: callers show this sentence and may keep the raw text under a "Details" disclosure. Pure.
 */
const RULES: readonly (readonly [RegExp, string])[] = [
  [
    /HA_URL|HA_TOKEN|not set|not configured|no home assistant/i,
    'Home Assistant is not connected yet.',
  ],
  [
    /\b40[13]\b|unauthori[sz]ed|forbidden|invalid.*token|token.*(refused|invalid|rejected)/i,
    'Home Assistant refused the access token.',
  ],
  [
    /timed? ?out|timeout|did not answer|took too long|aborted/i,
    'Home Assistant did not answer in time.',
  ],
  [
    /fetch failed|failed to fetch|network|econn|enotfound|eai_again|unreachable|could not reach|cannot reach|offline|load failed/i,
    'Doshy cannot reach Home Assistant.',
  ],
  [
    /\b5\d\d\b|server error|bad gateway|unavailable/i,
    'Home Assistant had a problem and could not answer.',
  ],
];

/** The sentence for `raw`; `fallback` when nothing in it is recognised (never the raw text). */
export function plainError(
  raw: string | null | undefined,
  fallback = 'Something went wrong.',
): string {
  if (!raw) return fallback;
  return RULES.find(([re]) => re.test(raw))?.[1] ?? fallback;
}
