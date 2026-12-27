// How the page tells an answer the offline service worker served from its cache (public/sw.js, docs/offline.md) from a live one. The headers are written by the worker and read
// here, by the page side that needs them (core and the Home Assistant states client), so the names live in core; the worker's own rules are src/features/offline/domain/sw-rules.utils.ts.

/** Added by the worker to an answer it served from its cache because the network failed: "stale" + when that copy was stored (epoch ms). */
export const STALE_HEADER = 'x-doshy-cache';
export const CACHED_AT_HEADER = 'x-doshy-cached-at';

/** Added by the server to a states answer it served from its last good copy because Home Assistant did not answer: when that copy was read (epoch ms). */
export const HA_STALE_AT_HEADER = 'x-doshy-ha-stale-at';

type HeaderReader = { get(name: string): string | null };

/** The worker served this answer from its cache: it may be old and must not be treated as what the server says now. */
export const isStaleAnswer = (h: HeaderReader): boolean => h.get(STALE_HEADER) === 'stale';

/** When a stale answer was stored (epoch ms), or null for a live answer or a missing / odd timestamp. */
export function cachedAtOf(h: HeaderReader): number | null {
  if (!isStaleAnswer(h)) return null;
  const at = Number(h.get(CACHED_AT_HEADER));
  return Number.isFinite(at) && at > 0 ? at : null;
}

/** When the server last read the states from Home Assistant, only while it serves that copy instead of a fresh one; null for a fresh answer or an odd value. */
export function haStaleAtOf(h: HeaderReader): number | null {
  const at = Number(h.get(HA_STALE_AT_HEADER));
  return Number.isFinite(at) && at > 0 ? at : null;
}
