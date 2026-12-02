// Home Assistant writes a moment three ways (epoch seconds, epoch milliseconds, ISO text); the history layer reads all of them. Pure.

/** A moment as epoch milliseconds, or null when it is none of the three. Numbers below 1e12 are seconds (that is before 2001 in milliseconds). */
export function epochMs(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v < 1e12 ? v * 1000 : v) : null;
  if (typeof v === 'string' && v) {
    const n = Date.parse(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
