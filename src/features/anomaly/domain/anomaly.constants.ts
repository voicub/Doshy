/** A good scan is kept this long, in the browser (per home, plan and sensor list) and on the server (per home and sensor list). "Check now" asks for a fresh one. */
export const ANOMALY_CACHE_MS = 15 * 60_000;

/** The server keeps this many answers: one per home and sensor list. */
export const ANOMALY_CACHE_MAX = 4;
