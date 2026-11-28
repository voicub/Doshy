export const SKETCHFAB_API = 'https://api.sketchfab.com/v3';
export const MAX_ARCHIVE = 60 * 1024 * 1024;
export const MAX_UNZIPPED = 200 * 1024 * 1024;
export const MAX_ENTRIES = 2000;
/** Downloads may only come from these hosts (the signed links point at Amazon or CloudFront). */
export const DOWNLOAD_HOSTS = /(^|\.)(amazonaws\.com|sketchfab\.com|skfb\.ms|cloudfront\.net)$/i;
export const SEARCH_TIMEOUT_MS = 15000;
export const DOWNLOAD_TIMEOUT_MS = 60000;
