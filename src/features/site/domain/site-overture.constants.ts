export const OVERTURE_ATTRIBUTION =
  'Buildings: Overture Maps Foundation (\u00a9 OpenStreetMap contributors, Esri Community Maps, Microsoft, Google and others; see CREDITS.md)';

/** How long the discovered release is trusted. Overture releases monthly; a day keeps new data within a day of release. */
export const RELEASE_TTL_MS = 24 * 3600_000;
/** Tiles of one release stay a month; a new release has new file names anyway. */
export const OVERTURE_TTL_MS = 30 * 24 * 3600_000;
export const OVERTURE_CACHE_CAP_BYTES = 150 * 1024 * 1024;
/** A tile that is bigger inside the archive is not read. */
export const MAX_STORED_TILE = 4 * 1024 * 1024;
/** A tile that inflates to more than this is not accepted (archive or disk cache). */
export const MAX_TILE_BYTES = 24 * 1024 * 1024;
/** The archives kept in memory (header and directories), one per release. */
export const MAX_ARCHIVES = 3;
