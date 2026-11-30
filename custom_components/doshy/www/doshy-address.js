// Where Doshy is for this browser: what the card and the bridge page ask the integration (websocket `doshy/config`), how they read the answer, how long they keep asking, and the words
// for a failure. No DOM and no Home Assistant here, so Node can test it (scripts/doshy-address.test.mjs). The integration decides and words the reasons (diagnostics.py); this file only
// reads them, and words what only the browser knows (the integration is not there, no ingress session).
import { mixedContent } from "./doshy-card-url.js";

/** The pauses between asks while the answer may still get better (Home Assistant or the add-on is starting): six more tries in about 95 seconds, then the note says what is wrong. */
export const PAUSES_MS = [1500, 3000, 6000, 12000, 24000, 48000];

const FAILURES = {
  unknown_command: [
    "The Doshy integration is not running in Home Assistant",
    "Home Assistant does not know the question the card asks (doshy/config): the integration is still loading, or it is not installed. Restart Home Assistant, then reload this page.",
  ],
  not_found: ["The Doshy integration is not set up", "Add it in Settings, Devices and services, or give the card a url."],
};

const text = (value, limit) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, limit) : "");

/** What a failed question is called: the code of Home Assistant's websocket error (`unknown_command`, `not_found`, ...), else `no_answer`. */
export function failureCode(error) {
  return typeof error?.code === "string" && /^[a-z0-9_]{1,40}$/.test(error.code) ? error.code : "no_answer";
}

/** The answer when the question itself failed: `{ ok: false, code, transient: true, problem, detail }`. Asking again is always worth it (Home Assistant may be starting). */
export function failedAnswer(error) {
  const code = failureCode(error);
  const [head, body] = FAILURES[code] ?? ["Home Assistant did not answer the card", `The question to the Doshy integration failed (${code}). Reload this page; if it stays like this, restart Home Assistant.`];
  return { ok: false, code, transient: true, problem: { head, text: body }, detail: `doshy: config=${code}` };
}

/** The reply of `doshy/config` as `{ ok: true, url, ingress, direct, slug, useIngress, reason, transient, problem, detail, integration, index }`; a reply that is not one is a failed answer. */
export function parseAnswer(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.url !== "string") return failedAnswer({ code: "bad_answer" });
  const problem = raw.problem && typeof raw.problem === "object" && text(raw.problem.head, 200) ? { head: text(raw.problem.head, 200), text: text(raw.problem.text, 600) } : null;
  return {
    ok: true,
    url: raw.url,
    ingress: raw.ingress === true,
    direct: typeof raw.direct === "string" ? raw.direct : raw.url,
    slug: typeof raw.slug === "string" && raw.slug ? raw.slug : undefined,
    useIngress: raw.use_ingress !== false,
    reason: text(raw.reason, 60) || null,
    // an integration older than this one says nothing about it: asking again a few times costs nothing
    transient: raw.transient === undefined ? true : raw.transient === true,
    problem,
    detail: text(raw.detail, 300) || "doshy: integration=unknown",
    integration: text(raw.integration, 40),
    index: text(raw.index, 40),
  };
}

/** True when the answer may get better by asking again: the question failed, or there is no ingress address yet for a page that cannot show Doshy's own address (https over http). */
export function needsMore(answer, pageProtocol) {
  if (!answer.ok) return true;
  return !answer.ingress && answer.transient && mixedContent(pageProtocol, answer.direct);
}

/**
 * Asks until the answer is good for this page or the pauses run out; resolves to the last answer.
 * `ask(refresh)` makes one question (`hass.callWS`); `refresh` is false for the first ask (the integration asks Doshy itself when it must) and true after (it asks even for a settled reason).
 * `onAnswer(answer, more, tries)` is called after each answer (`more`: another ask follows). `sleep(ms)`, `cancelled()` and `first` (ask with refresh from the start) are injected.
 */
export async function findAddress({ ask, pageProtocol, sleep, onAnswer, cancelled = () => false, first = false }) {
  for (let tries = 0; ; tries++) {
    const answer = await Promise.resolve()
      .then(() => ask(first || tries > 0))
      .then(parseAnswer, failedAnswer);
    const more = !cancelled() && tries < PAUSES_MS.length && needsMore(answer, pageProtocol);
    onAnswer?.(answer, more, tries + 1);
    if (!more) return answer;
    await sleep(PAUSES_MS[tries]);
    if (cancelled()) return answer;
  }
}

const INGRESS_PATH = /^\/api\/hassio_ingress\/[A-Za-z0-9_-]{1,128}$/;

/**
 * Where the bridge page goes for `path` (a path of Doshy such as `/m/3?embed=1`): the ingress path of the answer (it must be one) or Doshy's own address (http or https, no login in it)
 * followed by `path`. `{ url, ingress }`, or null when the answer has neither or `path` is null.
 */
export function bridgeTarget(answer, path) {
  if (!answer.ok || path === null) return null;
  if (answer.ingress) return INGRESS_PATH.test(answer.url) ? { url: answer.url + path, ingress: true } : null;
  try {
    const u = new URL(answer.direct);
    return /^https?:$/.test(u.protocol) && !u.username && !u.password ? { url: u.origin + u.pathname.replace(/\/+$/, "") + path, ingress: false } : null;
  } catch {
    return null;
  }
}

/** The line to copy: the integration's own (`doshy: ingress=missing reason=... index=ok`), then what the browser adds. */
export function detailLine(answer, { session = "skipped", page, card } = {}) {
  const parts = [answer.detail, `session=${session}`];
  if (page) parts.push(`page=${page}`);
  if (card) parts.push(`card=${card}`);
  return parts.join(" ");
}

/** A sentence when the card file in the browser is not the integration's version (the browser kept an old copy), else "". */
export function staleHint(answer, card) {
  if (!answer.ok || !answer.integration || !card || answer.integration === card) return "";
  return `This browser runs card file ${card} but the integration is ${answer.integration}: reload the page without the cache (Ctrl+Shift+R, or clear the app's cache in the companion app).`;
}

/** The note for an ingress session that could not be made (`failure`: what the session keeper last saw, e.g. `unauthorized`, or null). */
export function sessionProblem(failure) {
  return {
    head: "Home Assistant did not give this browser a session for Doshy",
    text: `Home Assistant refused to open the Doshy add-on for this browser${failure ? ` (${failure})` : ""}. Reload the page. If it stays like this, open the Doshy add-on from the sidebar once, and check that the add-on is running and that its panel is not set to administrators only if you are not one.`,
  };
}

/** The block the diagnostics page adds to the integration's lines: what only the browser can check. */
export function browserLines({ page, origin, card, session, probe }) {
  return [`browser: page=${page} origin=${origin} card=${card || "unknown"} session=${session}`, `ingress page: ${probe}`];
}
