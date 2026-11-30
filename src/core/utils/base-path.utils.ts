// Inside Home Assistant's sidebar (add-on ingress) Doshy is served under `/api/hassio_ingress/<token>`; everywhere else (port 3000, Docker, `npm run dev`) there is no prefix.
// The add-on's front server puts the prefix into every page it serves as `window.__DOSHY_BASE__` (scripts/ingress-shim.mjs), and the same script prefixes what the page fetches,
// the images it loads and the history it writes. What a script cannot reach is handled here: `location.assign`, `location.href =` and CSS `url(/x)` need `withBase`, and a
// path read from `location.pathname` needs `appPathname`. docs/home-assistant.md.

declare global {
  interface Window {
    __DOSHY_BASE__?: string;
  }
}

/** The ingress prefix of this page (`/api/hassio_ingress/<token>`), or '' when Doshy is not shown through ingress (and always on the server). */
export const basePath = (): string =>
  typeof window === 'undefined' ? '' : (window.__DOSHY_BASE__ ?? '');

/** Is this page shown through Home Assistant's ingress? */
export const inIngress = (): boolean => basePath() !== '';

/** `/m/3` -> `<base>/m/3`. Other addresses (`https://...`, `//host/...`, `?x=1`, `./x`, one that already has the prefix) come back unchanged. */
export function withBase(url: string, base: string = basePath()): string {
  if (!base || !url.startsWith('/') || url.startsWith('//')) return url;
  const prefixed = url === base || ['/', '?', '#'].some((c) => url.startsWith(base + c));
  return prefixed ? url : base + url;
}

/** `/api/hassio_ingress/<token>/m/3` -> `/m/3`: the path as Doshy's own routes know it. */
export function withoutBase(pathname: string, base: string = basePath()): string {
  if (!base || !pathname.startsWith(base)) return pathname;
  const rest = pathname.slice(base.length);
  return rest === '' ? '/' : rest.startsWith('/') ? rest : pathname;
}

/** `location.pathname` without the ingress prefix. */
export const appPathname = (): string => withoutBase(location.pathname);
