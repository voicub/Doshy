/** The settings row that holds what the dawn rule remembers and the last thing it did per curtain. */
export const CURTAIN_AUTOMATION_KEY = 'curtain-automation';
export const TICK_MS = 60_000;
export const MAX_BACKOFF_MS = 15 * 60_000;
export const FIRST_TICK_MS = 10_000;
export const MAX_CURTAINS = 100;
export const MAX_WHY = 160;
/** The dashboard asks the server what the rule did this often. */
export const STATUS_POLL_MS = 30_000;
// Few entities are needed (the sun and the curtains' covers): asking for just those is a handful of tiny requests, where the full list is ~1000 entities
// Home Assistant must serialise every minute, for ever. Past this many it is cheaper to take the list once.
export const MAX_SINGLE_READS = 8;
