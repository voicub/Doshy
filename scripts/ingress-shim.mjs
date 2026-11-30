// The page side of Home Assistant ingress. The ingress front server (scripts/ingress-server.mjs) puts `shimSource(base)` as the first script in <head> of every page it
// serves under `base` (`/api/hassio_ingress/<token>`), so every URL the app builds as an absolute path ("/api/db/plans", "/m/3") reaches Doshy and not Home Assistant's root.
// `ingressShim` is stringified into the page: it must stay self-contained (no import, no name from this file) and written for a browser. Tests: scripts/ingress-shim.test.mjs.

/**
 * Prefix root-relative and same-origin absolute URLs with `base` in everything the page can fetch or navigate with, and publish the base for the app.
 * Not patchable (the browser forbids it): `location.assign`, `location.href =` and CSS `url(/x)` set from script; the app calls `withBase` there
 * (src/core/utils/base-path.utils.ts).
 */
export function ingressShim(base, win) {
  const loc = win.location;
  const isBased = (p) => p === base || ['/', '?', '#'].some((c) => p.startsWith(base + c));
  const str = (u) => (typeof u === 'string' ? u : u instanceof win.URL ? u.href : u);

  /** `/x` -> `<base>/x`, `https://this-origin/x` -> `https://this-origin<base>/x`. Relative (`./x`, `x`, `?q`, `#h`), `//host`, other schemes and prefixed URLs come back unchanged. */
  const prefix = (raw) => {
    const u = str(raw);
    if (typeof u !== 'string') return raw;
    if (u.charCodeAt(0) === 47) {
      const next = u.charCodeAt(1);
      return next === 47 || next === 92 || isBased(u) ? u : base + u;
    }
    if (u === loc.origin) return u + base + '/';
    if (!u.startsWith(loc.origin + '/')) return u;
    const rest = u.slice(loc.origin.length);
    return isBased(rest) ? u : loc.origin + base + rest;
  };

  /** A WebSocket address: `ws(s)://this-host/x` is the same site as `http(s)://this-host/x`. */
  const prefixWs = (raw) => {
    const u = str(raw);
    const m = typeof u === 'string' && /^(wss?:)\/\/([^/?#]*)(.*)$/i.exec(u);
    if (!m) return prefix(raw);
    if (m[2] !== loc.host || isBased(m[3])) return u;
    return m[1] + '//' + m[2] + (m[3] === '' ? base + '/' : base + m[3]);
  };

  /** Replace a constructor that takes an address first (`new EventSource(url)`): same prototype, so `instanceof` and the static constants keep working. */
  const wrap = (name, fn) => {
    const Native = win[name];
    if (typeof Native !== 'function') return;
    const Wrapped = function () {
      const args = [].slice.call(arguments);
      if (args.length > 0) args[0] = fn(args[0]);
      return Reflect.construct(Native, args);
    };
    Wrapped.prototype = Native.prototype;
    Object.setPrototypeOf(Wrapped, Native);
    win[name] = Wrapped;
  };

  const nativeFetch = win.fetch;
  if (typeof nativeFetch === 'function')
    win.fetch = function (input, init) {
      if (input instanceof win.Request) {
        const url = prefix(input.url);
        return nativeFetch.call(win, url === input.url ? input : new win.Request(url, input), init);
      }
      return nativeFetch.call(win, prefix(input), init);
    };

  const xhr = win.XMLHttpRequest && win.XMLHttpRequest.prototype;
  if (xhr) {
    const open = xhr.open;
    xhr.open = function (method, url) {
      const args = [].slice.call(arguments);
      args[1] = prefix(url);
      return open.apply(this, args);
    };
  }

  wrap('EventSource', prefix);
  wrap('WebSocket', prefixWs);
  wrap('Worker', prefix);
  wrap('SharedWorker', prefix);
  wrap('Audio', prefix);

  if (win.navigator && typeof win.navigator.sendBeacon === 'function') {
    const beacon = win.navigator.sendBeacon;
    win.navigator.sendBeacon = function (url, data) {
      return beacon.call(this, prefix(url), data);
    };
  }

  ['pushState', 'replaceState'].forEach((name) => {
    const native = win.history[name];
    win.history[name] = function (state, title, url) {
      return native.call(this, state, title, url === undefined || url === null ? url : prefix(url));
    };
  });

  const open = win.open;
  win.open = function (url) {
    const args = [].slice.call(arguments);
    if (args.length > 0 && args[0] !== undefined && args[0] !== '') args[0] = prefix(args[0]);
    return open.apply(this, args);
  };

  // Markup the app builds (React calls setAttribute) and the properties scripts assign.
  const URL_ATTRIBUTES = ['href', 'src', 'action', 'poster'];
  const setAttribute = win.Element.prototype.setAttribute;
  win.Element.prototype.setAttribute = function (name, value) {
    const isUrl =
      typeof value === 'string' &&
      value.charCodeAt(0) === 47 &&
      URL_ATTRIBUTES.indexOf(String(name).toLowerCase()) >= 0;
    return setAttribute.call(this, name, isUrl ? prefix(value) : value);
  };
  [
    ['HTMLImageElement', 'src'],
    ['HTMLScriptElement', 'src'],
    ['HTMLLinkElement', 'href'],
    ['HTMLAnchorElement', 'href'],
    ['HTMLIFrameElement', 'src'],
    ['HTMLSourceElement', 'src'],
    ['HTMLMediaElement', 'src'],
    ['HTMLTrackElement', 'src'],
    ['HTMLEmbedElement', 'src'],
    ['HTMLInputElement', 'src'],
    ['HTMLVideoElement', 'poster'],
    ['HTMLFormElement', 'action'],
  ].forEach((pair) => {
    const proto = win[pair[0]] && win[pair[0]].prototype;
    const descriptor = proto && Object.getOwnPropertyDescriptor(proto, pair[1]);
    if (!descriptor || !descriptor.set) return;
    Object.defineProperty(proto, pair[1], {
      configurable: true,
      enumerable: descriptor.enumerable,
      get: descriptor.get,
      set: function (value) {
        descriptor.set.call(this, prefix(value));
      },
    });
  });

  win.__DOSHY_BASE__ = base;
  // Turbopack's loader reads this global (when it is a string) as the place of `/_next/`: chunks that load later come from under the base too.
  win.TURBOPACK_CHUNK_BASE_PATH = base + '/_next/';
  return { prefix, prefixWs };
}

/** The inline script for a page under `base`: the function above, called with the real `window`. `base` was validated by ingressBase and is JSON-quoted. */
export const shimSource = (base) => `(${ingressShim.toString()})(${JSON.stringify(base)},window);`;
