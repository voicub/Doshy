// The ingress session cookie, without a DOM and without Home Assistant, so Node can test it (scripts/doshy-ingress-session.test.mjs).
//
// Why it exists: when Doshy runs as a Home Assistant add-on it is served at /api/hassio_ingress/<token>/ by Home Assistant and the Supervisor, and the Supervisor
// answers 401 to any browser without a valid `ingress_session` cookie. Home Assistant's own add-on panel creates that cookie before it loads the frame (frontend:
// src/data/hassio/ingress.ts, src/panels/app/ha-panel-app.ts); a Lovelace card or an iframe panel of this integration does not, so it has to be done here, the same way:
//   create:   websocket `supervisor/ingress/session` { slug } -> { session }   (any user, if the add-on's panel is not admin only; older Home Assistant: the
//             admin-only-since-then generic `supervisor/api` { endpoint: "/ingress/session", method: "post" }, which also let every user in)
//   cookie:   ingress_session=<session>; path=/api/hassio_ingress/; SameSite=Strict; Secure on https (written by JavaScript, so not HttpOnly)
//   extend:   `supervisor/ingress/validate_session` { session }; an error means expired, so create again. The Supervisor expires a session 15 minutes after its last
//             use (every proxied request counts); Home Assistant's panel validates every minute, and so does this.

export const COOKIE_NAME = "ingress_session";
export const COOKIE_PATH = "/api/hassio_ingress/";
/** What `supervisor/ingress/session` answers is a long hex string; anything else is not written into a cookie. */
const SESSION_SHAPE = /^[A-Za-z0-9_-]{16,512}$/;
/** A session confirmed this recently needs no new call before a frame loads. */
const FRESH_MS = 2 * 60 * 1000;
/** Like Home Assistant's own panel: well inside the Supervisor's 15 minutes. */
export const REFRESH_MS = 60 * 1000;
/** `ensure` tries again after these pauses (milliseconds), then gives up for now: 5 tries in about 8 seconds. */
const BACKOFF_MS = [500, 1500, 2500, 3500];
/** A path of Doshy that starts with one slash (no `//` start, no backslash, no control characters): what the bridge page appends to the address the integration chose. */
const PATH = /^\/(?!\/)[^\u0000-\u001f\u007f\\]*$/;

/** The cookie text for `document.cookie`, or null for a session that does not look like one. */
export function cookieText(session, https) {
  if (typeof session !== "string" || !SESSION_SHAPE.test(session)) return null;
  return `${COOKIE_NAME}=${session};path=${COOKIE_PATH};SameSite=Strict${https ? ";Secure" : ""}`;
}

/** The `path` of the bridge page (`open.html?path=/m/3%3Fembed%3D1`) when it is a path of Doshy, else null: it is only ever put after an address, so it can never name another host. */
export function bridgePath(search) {
  const path = new URLSearchParams(search).get("path");
  return path !== null && PATH.test(path) && !/(?:^|\/)\.\.(?:[/?#]|$)/.test(path) ? path : null;
}

/** What a refused call to Home Assistant is called in a note: its error code and message, cut down to plain characters. */
function describeFailure(error) {
  const code = typeof error?.code === "string" || typeof error?.code === "number" ? String(error.code) : "error";
  const message = typeof error?.message === "string" ? error.message : "";
  return `${code}${message && message !== code ? `: ${message}` : ""}`.replace(/[^A-Za-z0-9 _.:,'-]/g, "").slice(0, 80);
}

const noop = () => undefined;

/**
 * Keeps one ingress session fresh. Everything outside is injected:
 * `getHass()` gives Home Assistant's frontend object (`callWS`), `writeCookie(session)` sets the cookie, `now()` is the clock in milliseconds,
 * `sleep(ms)` a pause, `every(fn, ms)` a repeating timer that returns what stops it.
 * `ensure(slug, hass)` resolves true once a session cookie has been written (or confirmed fresh), false when it could not be done; it never rejects.
 * `refresh()` extends the session (or makes a new one) and is called every minute after the first `ensure`, and when the page becomes visible again.
 */
export function createSessionKeeper({ getHass, writeCookie, now, sleep, every }) {
  let session = null;
  let confirmedAt = 0;
  let slug = null;
  let route = "dedicated"; // "legacy": the generic supervisor/api tunnel, the only one on an older Home Assistant
  let pending = null;
  let refreshing = null;
  let asked = false;
  let stopTimer = null;
  let lastHass = null;
  let failure = null; // what Home Assistant last refused with (or why no try was made), for the note a card shows; null after a success

  const callWS = (hass, msg) => hass.callWS(msg);

  /** One attempt at a new session; true when the cookie is written. */
  async function create(hass) {
    let reply;
    let refused; // the dedicated route's refusal: it says more than the old route's, which fails for everyone who is not an administrator
    if (slug && route === "dedicated") {
      try {
        reply = await callWS(hass, { type: "supervisor/ingress/session", slug });
      } catch (err) {
        if (err?.code === "unknown_command") route = "legacy"; // an older Home Assistant does not have the command: do not ask again
        else refused = err;
        // any other refusal: the old route is tried once as well (an administrator is let in by it on a Home Assistant that has both; for others it refuses and the error ends this try)
      }
    }
    if (reply === undefined) {
      try {
        reply = await callWS(hass, { type: "supervisor/api", endpoint: "/ingress/session", method: "post" });
      } catch (err) {
        throw refused ?? err;
      }
    }
    try {
      if (writeCookie(reply?.session) !== true) {
        failure = "bad_session";
        return false;
      }
    } catch {
      failure = "bad_session";
      return false;
    }
    session = reply.session;
    confirmedAt = now();
    failure = null;
    return true;
  }

  async function validate(hass) {
    const msg =
      route === "dedicated" && slug
        ? { type: "supervisor/ingress/validate_session", session }
        : { type: "supervisor/api", endpoint: "/ingress/validate_session", method: "post", data: { session } };
    await callWS(hass, msg);
    confirmedAt = now();
  }

  /** One try: extend the session we hold, else make a new one. Never throws. */
  async function attempt(hint) {
    const hass = hint ?? getHass() ?? lastHass;
    if (!hass || typeof hass.callWS !== "function") {
      failure = "no_hass";
      return false;
    }
    lastHass = hass;
    try {
      if (session) {
        try {
          await validate(hass);
          return true;
        } catch {
          session = null; // expired or unknown: the cookie holds a dead session, replace it
        }
      }
      return await create(hass);
    } catch (err) {
      failure = describeFailure(err);
      return false;
    }
  }

  async function obtain(hint) {
    for (let i = 0; ; i++) {
      if (await attempt(hint)) return true;
      if (i >= BACKOFF_MS.length) return false;
      await sleep(BACKOFF_MS[i]);
    }
  }

  function start() {
    stopTimer ??= every(() => void keeper.refresh(), REFRESH_MS);
  }

  const keeper = {
    ensure(newSlug, hint) {
      if (typeof newSlug === "string" && newSlug) slug = newSlug;
      asked = true;
      start();
      if (session && now() - confirmedAt < FRESH_MS) return Promise.resolve(true);
      pending ??= obtain(hint).finally(() => {
        pending = null;
      });
      return pending;
    },
    /** What Home Assistant refused with on the last failed try (`unauthorized`, `unknown_error: ...`, `bad_session`, `no_hass`), or null after a success. */
    failure: () => failure,
    /** A single try (no waiting): the minute timer and a page that is visible again. A failure is retried by the next call. */
    refresh() {
      if (!asked) return Promise.resolve(false); // nobody needs a session yet
      refreshing ??= attempt(null).finally(() => {
        refreshing = null;
      });
      return refreshing;
    },
    stop() {
      (stopTimer ?? noop)();
      stopTimer = null;
    },
  };
  return keeper;
}
