// The clock side of the shared WebSocket session (src/core/services/home-assistant/ha-ws-session.utils.ts): its limits, and the pause before a new connect.
export const COMMAND_MS = 12_000; // under the browser's 15 s request limit
export const IDLE_MS = 5 * 60_000;
export const PING_MS = 30_000;
export const PONG_MS = 10_000;
export const STABLE_MS = 30_000; // a connection that was ready this long forgives its earlier failures
export const REFUSED_MS = 10 * 60_000;

const BACKOFF_FIRST_MS = 1000;
const BACKOFF_MAX_MS = 15_000; // a refused connect costs nothing: not much longer than a dashboard is willing to show old data after Home Assistant is back
const BACKOFF_JITTER = 0.2;

/** The pause after the `attempt`th failure in a row (1 s, 2, 4 ... 15 s), plus up to 20 percent so several sessions do not knock together. */
export const backoffMs = (attempt: number, random: () => number = Math.random): number =>
  Math.min(BACKOFF_MAX_MS, BACKOFF_FIRST_MS * 2 ** (attempt - 1)) * (1 + BACKOFF_JITTER * random());

/** A timeout that never keeps the process (or a test run) alive. */
export function later(fn: () => void, ms: number): NodeJS.Timeout {
  const timer = setTimeout(fn, ms);
  timer.unref();
  return timer;
}
