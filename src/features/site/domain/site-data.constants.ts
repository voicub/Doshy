export const OVERPASS_URLS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
export const CACHE_TTL_MS = 30 * 24 * 3600_000;
/** A reply with a missing part (OpenStreetMap or the elevation service did not answer) is kept briefly, so a flaky minute does not stick for a month. */
export const PARTIAL_TTL_MS = 10 * 60_000;
