// One log line per incident, never one per request. A failure that keeps happening is logged at once, then only counted; once `windowMs` has passed the next failure logs one
// summary ("... (x37 in the last 10 minutes)"). When the thing works again one "answers again" line follows, and only if a failure line was logged before.
// Text that reaches the log is scrubbed: no address, no token-like string (HA_TOKEN and the tokens of extra homes must never be printed).
import { errorMessage } from '@/core/utils/guards.utils';

export type LogThrottle = {
  failed(key: string, message: string): void;
  recovered(key: string, message: string): void;
};

export type LogThrottleOptions = {
  windowMs?: number;
  now?: () => number;
  /** Where a line goes (default: `console.error`, the only way a server module reports in this app). */
  sink?: (line: string) => void;
};

const MAX_KEYS = 64;
const MAX_LINE = 200;
const MINUTE_MS = 60_000;

/** The text with every address and every long token-like run cut out, and at most MAX_LINE characters. */
export function scrub(text: string): string {
  return text
    .replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, '<address>')
    .replace(/[A-Za-z0-9_\-.+/=]{24,}/g, '<redacted>')
    .slice(0, MAX_LINE);
}

const spanOf = (ms: number): string =>
  ms >= MINUTE_MS
    ? `${Math.round(ms / MINUTE_MS)} minute${ms >= 1.5 * MINUTE_MS ? 's' : ''}`
    : `${Math.round(ms / 1000)} seconds`;

export function logThrottle(opts: LogThrottleOptions = {}): LogThrottle {
  const { windowMs = 10 * MINUTE_MS, now = Date.now, sink = (line) => console.error(line) } = opts;
  const state = new Map<string, { message: string; lastLineAt: number; count: number }>();
  return {
    failed(key, message) {
      const text = scrub(message);
      const s = state.get(key);
      if (!s || s.message !== text) {
        if (!s && state.size >= MAX_KEYS) state.delete(state.keys().next().value as string);
        state.set(key, { message: text, lastLineAt: now(), count: 0 });
        sink(text);
        return;
      }
      s.count++;
      if (now() - s.lastLineAt < windowMs) return;
      sink(`${text} (x${s.count} in the last ${spanOf(windowMs)})`);
      s.lastLineAt = now();
      s.count = 0;
    },
    recovered(key, message) {
      if (state.delete(key)) sink(scrub(message));
    },
  };
}

const plain = (e: unknown): string =>
  e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
    ? 'Home Assistant did not answer in time' // fetch's AbortSignal.timeout
    : errorMessage(e);

const shared = logThrottle();
const reported = new WeakSet<object>();

const keyOf = (scope: string, who?: string): string =>
  who === undefined ? scope : `${scope}\0${who}`;

/**
 * The one way a route or gateway reports that Home Assistant could not be asked. `scope` is a plain name (`notifications`, `states`...). The same error object is reported once, however many callers share it.
 * `who` (a home id, never a secret) only tells incidents apart: one offline home is not ended by another home answering. It is not part of the line.
 */
export function haProblem(scope: string, error: unknown, who?: string): void {
  if (typeof error === 'object' && error !== null) {
    if (reported.has(error)) return;
    reported.add(error);
  }
  shared.failed(keyOf(scope, who), `${scope}: ${plain(error)}`);
}

/** A scope (of that `who`) that failed answered again: one line, only when a failure line was logged. */
export function haRecovered(scope: string, who?: string): void {
  shared.recovered(keyOf(scope, who), `${scope}: Home Assistant answers again`);
}
