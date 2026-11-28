export const USER_AGENT = 'Doshy/1.0 (+https://github.com/voicub/Doshy; Material Design Icons)';
export const ICONIFY_HOST = 'api.iconify.design';
/** The most icons one request may ask for (the picker's grid is 24; a plan rarely names more than a dozen kinds). */
export const MAX_NAMES = 40;
export const MAX_SEARCH = 96;

/** Replies that must not be kept by the browser's HTTP cache. */
export const NO_STORE = { 'cache-control': 'no-store' } as const;
/** Icons never change once published, and a copy in the browser's HTTP cache saves a round trip: a day. */
export const ICON_CACHE = { 'cache-control': 'private, max-age=86400' } as const;
/** Search answers change slowly: an hour. */
export const SEARCH_CACHE = { 'cache-control': 'private, max-age=3600' } as const;
