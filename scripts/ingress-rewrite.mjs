// What the ingress front server (scripts/ingress-server.mjs) changes in the answers of the Doshy server so the app works under Home Assistant's ingress path.
// Pure functions, no I/O: scripts/ingress-rewrite.test.mjs. `base` is the ingress path of this installation, e.g. `/api/hassio_ingress/Xs3V...` (no trailing slash).
// See docs/home-assistant.md ("How ingress works") for the whole picture; the page side is scripts/ingress-shim.mjs.

/** The Supervisor sets `X-Ingress-Path` to exactly this shape; anything else is refused instead of being written into pages. */
const INGRESS_PATH = /^\/api\/hassio_ingress\/[A-Za-z0-9_-]{1,128}$/;

/** `X-Ingress-Path` -> the base. '' when the header is absent (plain proxy, nothing is rewritten), null when it is not an ingress path. */
export function ingressBase(header) {
  if (header === undefined || header === '') return '';
  const value = String(header).replace(/\/$/, '');
  return INGRESS_PATH.test(value) ? value : null;
}

/** A path-absolute URL gets the base once: `/x` -> `<base>/x`; `<base>/x` and `//host/x` are left alone. */
const fix = (path, base) =>
  path === base || path.startsWith(`${base}/`) || path.startsWith(`${base}?`) ? path : base + path;

// `href="/x"`, `src="/x"`, `action=` and `poster=` on a tag; a quoted value that starts with exactly one slash.
const TAG_URL =
  /(<(?:a|link|script|img|iframe|source|audio|video|form|embed|track|image)\b[^>]*?\s(?:href|src|action|poster)=)(["'])(\/(?!\/)[^"'<>\s]*)/gi;
// The same props inside the page's inline flight data (a JS string, so the quotes are escaped): `\"href\":\"/manifest.webmanifest\"`.
const FLIGHT_URL = /(\\"(?:href|src)\\":\\")(\/(?!\/)[^"\\]*)/g;
// Next's own files wherever they are named (tag, flight list, inline CSS), but not behind another host (`https://cdn/_next/`) or an already prefixed path.
const NEXT_FILES = /(?<![\w.:/-])\/_next\//g;
const HEAD_OPEN = /<head(?:\s[^>]*)?>/i;

/**
 * The page for this base: every URL the browser would fetch before any script runs (stylesheets, scripts, fonts, icons, the manifest) and the same URLs inside the
 * inline flight data (so React finds the tags it expects) get the base, and `shim` (the inline script, see ingress-shim.mjs) goes first in `<head>`.
 */
export function rewriteHtml(html, base, shim) {
  const out = html
    .replace(TAG_URL, (_m, head, quote, path) => head + quote + fix(path, base))
    .replace(FLIGHT_URL, (_m, head, path) => head + fix(path, base))
    .replace(NEXT_FILES, `${base}/_next/`);
  // A function replacement: the shim contains `$` characters a string replacement would read as patterns.
  return HEAD_OPEN.test(out)
    ? out.replace(HEAD_OPEN, (open) => `${open}<script>${shim}</script>`)
    : out;
}

/** A redirect target: `/m/1` -> `<base>/m/1`; an absolute address on one of this request's own hosts gets the base after the host. Anything else is untouched. */
export function rewriteLocation(location, base, hosts = []) {
  if (location.startsWith('/') && !location.startsWith('//')) return fix(location, base);
  const m = /^(https?:\/\/)([^/?#]+)(\/.*|)$/i.exec(location);
  if (!m || !hosts.includes(m[2].toLowerCase())) return location;
  return `${m[1]}${m[2]}${fix(m[3] || '/', base)}`;
}

/** A `Link` header (the preload hints Next sends with a page): `</_next/static/x.woff2>; rel=preload` -> `<<base>/_next/static/x.woff2>; rel=preload`. The browser acts on it before it reads the page. */
export const rewriteLink = (link, base) =>
  link.replace(/<(\/(?!\/)[^>]*)>/g, (_m, path) => `<${fix(path, base)}>`);

/**
 * The `X-Forwarded-Host` for a request that came through ingress. Doshy's same-origin check (src/core/services/http/http.utils.ts) compares the host of `Origin` with `Host` or
 * `X-Forwarded-Host`; behind a proxy that rewrites `Host` neither is the address the browser used and every save would be refused. The browser itself says when a request is
 * same-origin (`Sec-Fetch-Site`, which a web page cannot forge): then the host of `Origin` is the right value. Any other request keeps what it came with, so cross-site requests
 * stay refused by the check. `headers` are Node's (lower-case names).
 */
export function forwardedHost(headers) {
  if (headers['sec-fetch-site'] !== 'same-origin' || !headers.origin)
    return headers['x-forwarded-host'];
  try {
    return new URL(headers.origin).host;
  } catch {
    return headers['x-forwarded-host'];
  }
}

/** `Set-Cookie` with `Path=/x` -> `Path=<base>/x`, so a cookie Doshy scopes to a route (the guest PIN cookie) still reaches that route under the prefix. */
export const rewriteSetCookie = (cookie, base) =>
  cookie.replace(/(;\s*path=)(\/[^;]*)/i, (_m, head, path) => head + fix(path, base));

/** A web app manifest: its start address, scope, id and icon paths. Text that is not JSON is returned as it came. */
export function rewriteManifest(text, base) {
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    return text;
  }
  if (typeof doc !== 'object' || doc === null) return text;
  const put = (o, key) => {
    if (typeof o[key] === 'string' && o[key].startsWith('/') && !o[key].startsWith('//'))
      o[key] = fix(o[key], base);
  };
  for (const key of ['id', 'start_url', 'scope']) put(doc, key);
  for (const icon of [...(doc.icons ?? []), ...(doc.screenshots ?? [])]) put(icon, 'src');
  for (const s of doc.shortcuts ?? []) {
    put(s, 'url');
    for (const icon of s.icons ?? []) put(icon, 'src');
  }
  return JSON.stringify(doc);
}
