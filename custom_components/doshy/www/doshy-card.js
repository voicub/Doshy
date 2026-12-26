// doshy-card: the Doshy 3D home, or one of its mobile dashboards, as a Lovelace card. Plain JavaScript, no build step. The Doshy integration serves this file and
// adds it to every dashboard, so a card only needs `type: custom:doshy-card` (docs/lovelace-card.md).
import { detailLine, findAddress, PAUSES_MS, sessionProblem, staleHint } from "./doshy-address.js";
import { buildEmbedUrl, ingressProblem, mixedContent, normalizeHeight, waitsForTap } from "./doshy-card-url.js";
import { doshyIngress } from "./doshy-ingress.js"; // also what makes Home Assistant load the ingress session keeper on every page (this file is added to every page)

const CARD_VERSION = new URL(import.meta.url).searchParams.get("v") ?? ""; // the integration adds this file as `doshy-card.js?v=<version>`
const DOCS_URL = "https://github.com/voicub/Doshy/blob/main/docs/lovelace-card.md";
const DOSHY_SILENT_MS = 15000; // no load event after this long: say so instead of showing an empty box
const MASONRY_ROW_PX = 50; // Home Assistant's masonry view counts card sizes in rows of about 50 px
const FALLBACK_CARD_SIZE = 6;

const STYLE = `
  :host { display: block; }
  ha-card { overflow: hidden; position: relative; }
  .frame { position: relative; background: var(--ha-card-background, var(--card-background-color, #111)); }
  iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; display: block; opacity: 0; transition: opacity 0.3s; }
  .ready iframe { opacity: 1; }
  .ready .skeleton { display: none; }
  .view-only iframe { pointer-events: none; } /* the page behind the card keeps scrolling by touch; taps are for the dashboard */
  .skeleton { position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, var(--divider-color, rgba(127,127,127,.25)) 50%, transparent 70%) 0 0 / 200% 100%; opacity: .5; animation: sweep 1.6s linear infinite; }
  @keyframes sweep { to { background-position: -200% 0; } }
  @media (prefers-reduced-motion: reduce) { .skeleton { animation: none; } iframe { transition: none; } }
  .note { position: absolute; inset: 0; background: var(--ha-card-background, var(--card-background-color, #111)); display: flex; flex-direction: column; justify-content: center; gap: 8px; padding: 16px; box-sizing: border-box; overflow: auto; color: var(--primary-text-color); font-size: 14px; line-height: 1.4; }
  .note.problem { color: var(--warning-color, #b45309); }
  .note strong { display: block; color: var(--primary-text-color); }
  .note a { color: var(--primary-color); }
  .note code { word-break: break-all; }
  .note.status { color: var(--secondary-text-color); }
  .note .detail { display: block; font-size: 12px; opacity: .8; user-select: all; }
  .note button, .poster button { align-self: flex-start; font: inherit; cursor: pointer; color: var(--primary-color); background: none; border: 1px solid var(--primary-color); border-radius: 6px; padding: 4px 12px; }
  .poster { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; color: var(--primary-text-color); font-size: 14px; }
  .poster button { align-self: center; min-height: 44px; min-width: 44px; }
`;

/** The text of a frame's page when it can be read (the same origin), else "". */
function readFrameText(iframe) {
  try {
    return iframe.contentDocument?.body?.textContent ?? "";
  } catch {
    return "";
  }
}

/** The card shows a mobile dashboard (`dashboard: mobile:<id>`): a tall column of cards that taps are meant for. */
const isMobile = (config) => typeof config?.dashboard === "string" && config.dashboard.trim().startsWith("mobile:");

class DoshyCard extends HTMLElement {
  static getStubConfig() {
    return { view: "3d" };
  }

  static async getConfigElement() {
    await import("./doshy-card-editor.js");
    return document.createElement("doshy-card-editor");
  }

  setConfig(config) {
    if (!config || typeof config !== "object") throw new Error("The card needs settings (or just type: custom:doshy-card).");
    this._config = config;
    this._key = undefined;
    this._opened = false;
    this._ingressFailed = false;
    this._sessionNote = undefined;
    this._update();
  }

  set hass(hass) {
    // Home Assistant's connection came back after a loss: a card that is showing a problem asks again at once (the add-on may be up now)
    const back = hass?.connected !== false && this._lost === true;
    this._lost = hass?.connected === false;
    this._hass = hass;
    if (back && this._problemShown && !this._config?.url) return this._retryNow();
    this._update();
  }

  getCardSize() {
    const h = normalizeHeight(this._config?.height, isMobile(this._config));
    if (h?.kind === "px") return Math.max(1, Math.round(h.px / MASONRY_ROW_PX));
    const [w, hh] = h?.ratio.split("/").map(Number) ?? [];
    return this.offsetWidth && w && hh ? Math.max(1, Math.round((this.offsetWidth * hh) / w / MASONRY_ROW_PX)) : FALLBACK_CARD_SIZE;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 3, rows: "auto" }; // the card sets its own height (height option)
  }

  connectedCallback() {
    this._update();
  }

  disconnectedCallback() {
    clearTimeout(this._timer);
    this._timer = undefined;
  }

  /** Work out what to show from the settings, the integration's answer and the theme; touch the page only when that changed. */
  _update() {
    if (!this._config || !this._hass || !this.isConnected) return;
    // `lazy`: a "Show 3D" button first, the frame only after a tap (nothing is asked or loaded before it)
    if (!this._opened && waitsForTap(this._config, window.matchMedia("(max-width: 599px)").matches)) return this._present("lazy", () => this._renderLazy());
    this._opened = true;
    const own = Boolean(this._config.url);
    if (!own && this._answer === undefined) {
      this._findAddress();
      return this._present("asking", () => this._renderAsking());
    }
    const answer = own ? null : this._answer;
    // Doshy as an add-on is opened through Home Assistant (ingress); when no session can be made and Doshy's own address can be shown on this page, the card falls back to it
    const defaultUrl = answer?.ok ? (this._ingressFailed ? answer.direct : answer.url) : undefined;
    const result = buildEmbedUrl(this._config, { defaultUrl, dark: this._hass.themes?.darkMode, pageProtocol: location.protocol, origin: location.origin });
    const note = own ? null : this._addressNote(answer, result);
    this._problemShown = Boolean(note) || (!own && result.ok && result.mixed);
    this._present(JSON.stringify([result, note, this._config.title, this._config.height]), () => this._render(result, note));
  }

  /** Render only when `key` is not what is shown (most hass updates change nothing here: never reload the 3D scene for them). */
  _present(key, render) {
    if (key === this._key) return;
    this._key = key;
    render();
  }

  /**
   * What the integration's answer means for this card, when it is a problem: `{ head, text, detail, status }` or null. `status` is true while the card is still asking again (the reason may
   * pass: Home Assistant or the add-on is starting), so the note says what it is waiting for instead of giving up.
   */
  _addressNote(answer, result) {
    let problem = this._sessionNote;
    if (!problem && !answer.ok) problem = answer.problem;
    // an integration older than this card words nothing: while the card still asks it says so, and once it has stopped the card's own mixed content note follows
    if (!problem && !answer.ingress && result.ok && result.mixed) problem = answer.problem ?? (this._looking ? { head: "Doshy is at a plain http address", text: "" } : null);
    if (!problem) return null;
    const detail = detailLine(answer, { session: this._session ?? "skipped", page: location.protocol.slice(0, -1), card: CARD_VERSION });
    const stale = staleHint(answer, CARD_VERSION);
    if (this._looking && !this._sessionNote) {
      return { status: true, head: "Looking for Doshy through Home Assistant", text: `${problem.head}. Asking again (${this._tries ?? 1} of ${PAUSES_MS.length + 1}).`, detail };
    }
    return { head: problem.head, text: stale ? `${problem.text} ${stale}` : problem.text, detail, retry: true };
  }

  /**
   * Where Doshy is (a websocket command of the integration; it holds nothing secret): `url` is what the card puts in its frame, which is Home Assistant's own ingress path when Doshy is an
   * add-on (`ingress: true`, with the add-on's `slug`), `direct` Doshy's own address. A late answer is picked up: while the page cannot show Doshy's own address and the integration says the
   * reason may pass, the card asks again with growing pauses (doshy-address.js), and again when Home Assistant reconnects or the owner presses the button.
   */
  _findAddress(first = false) {
    if (this._looking) return;
    this._looking = true;
    this._tries = 0;
    const run = (this._run = (this._run ?? 0) + 1);
    findAddress({
      ask: (refresh) => this._hass.callWS(refresh ? { type: "doshy/config", refresh: true } : { type: "doshy/config" }),
      pageProtocol: location.protocol,
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      first,
      cancelled: () => run !== this._run || !this.isConnected,
      onAnswer: (answer, more, tries) => {
        this._answer = answer;
        this._tries = tries;
        this._looking = more;
        this._update();
      },
    }).finally(() => {
      if (run !== this._run) return;
      this._looking = false;
      this._update();
    });
  }

  /** The "Try again" button, a reconnect: forget what was learned and ask again, forcing the integration to ask Doshy. */
  _retryNow() {
    this._run = (this._run ?? 0) + 1; // a loop in progress is dropped
    this._looking = false;
    this._answer = undefined;
    this._sessionNote = undefined;
    this._session = undefined;
    this._ingressFailed = false;
    this._key = undefined;
    this._findAddress(true);
    this._update();
  }

  /** The card's box (title, frame) with `fill(frame)` called on the frame; returns the frame. */
  _box(fill) {
    clearTimeout(this._timer);
    this._renders = (this._renders ?? 0) + 1; // a render that waits for the ingress session is dropped when a newer one has started
    const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    const card = document.createElement("ha-card");
    if (this._config.title) card.setAttribute("header", String(this._config.title));
    const frame = document.createElement("div");
    frame.className = "frame";
    const h = normalizeHeight(this._config.height, isMobile(this._config)) ?? normalizeHeight(undefined);
    if (h.kind === "px") frame.style.height = `${h.px}px`;
    else frame.style.aspectRatio = h.ratio;
    card.append(frame);
    const style = document.createElement("style");
    style.textContent = STYLE;
    root.replaceChildren(style, card);
    fill?.(frame);
    return frame;
  }

  /** The card of a `lazy` card that has not been opened: its name and a button, no frame (a 3D scene is heavy, and an interactive one takes the touch away from the page's scrolling). */
  _renderLazy() {
    const root = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    const card = document.createElement("ha-card");
    if (this._config.title) card.setAttribute("header", String(this._config.title));
    const poster = document.createElement("div");
    poster.className = "poster";
    const [, kind, name] = /^(room|rack)(?::\s*(.*))?$/i.exec(String(this._config.view ?? "").trim()) ?? [];
    const label = document.createElement("span");
    label.textContent = kind?.toLowerCase() === "rack" ? (name ? `3D view of ${name}` : "Your rack in 3D") : name ? `3D view of ${name}` : "Your home in 3D";
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Show 3D";
    button.addEventListener("click", () => {
      this._opened = true;
      this._key = undefined;
      this._update();
    });
    poster.append(label, button);
    card.append(poster);
    const style = document.createElement("style");
    style.textContent = STYLE;
    root.replaceChildren(style, card);
  }

  /** Before the integration has answered: an empty box with the loading sweep. */
  _renderAsking() {
    this._box((frame) => {
      const skeleton = document.createElement("div");
      skeleton.className = "skeleton";
      frame.append(skeleton);
    });
  }

  _render(result, note) {
    const frame = this._box();
    if (note) return frame.append(this._problemNote(note));
    if (!result.ok) return frame.append(this._note("problem", "Doshy card", result.reason));
    if (result.mixed) return frame.append(this._mixedNote(result.url));

    if (!result.interactive) frame.classList.add("view-only");
    const iframe = document.createElement("iframe");
    iframe.title = result.mobile ? "Doshy mobile dashboard" : /^rack/i.test(String(this._config.view ?? "").trim()) ? "Doshy 3D rack" : "Doshy 3D home";
    iframe.referrerPolicy = "no-referrer";
    iframe.allow = "fullscreen";
    const skeleton = document.createElement("div");
    skeleton.className = "skeleton";
    frame.append(iframe, skeleton);
    iframe.addEventListener("load", () => {
      clearTimeout(this._timer);
      // Home Assistant answers an ingress page it cannot serve (no session, add-on stopped, admin only) with a one line text page of the same origin: say what it means
      const problem = result.ingress ? ingressProblem(readFrameText(iframe)) : null;
      if (problem) return frame.append(this._problemNote({ head: problem.head, text: problem.text, detail: this._detail("ok"), retry: true }));
      frame.classList.add("ready");
      frame.querySelector(".note")?.remove();
    });
    const start = () => {
      this._timer = setTimeout(() => {
        if (frame.classList.contains("ready") || !frame.isConnected) return;
        if (result.ingress) {
          return frame.append(this._problemNote({ head: "Doshy did not answer through Home Assistant", text: "Doshy runs as a Home Assistant add-on and is opened through it. Check that the Doshy add-on is running (Settings, Add-ons), then try again.", detail: this._detail("ok"), retry: true }));
        }
        const origin = new URL(result.url).origin;
        frame.append(this._note("problem", `Doshy did not answer at ${origin}`, "Check that Doshy is running and that this device can reach that address."));
      }, DOSHY_SILENT_MS);
      iframe.src = result.url;
    };
    if (!result.ingress) return start();

    // An ingress page is refused without the ingress session cookie: make sure it exists before the frame loads (a newer render makes this one obsolete)
    const render = this._renders;
    const own = Boolean(this._config.url);
    doshyIngress.ensure(own ? undefined : this._answer?.slug, this._hass).then((ok) => {
      if (render !== this._renders || !frame.isConnected) return;
      if (ok) {
        this._session = "ok";
        return start();
      }
      const failure = doshyIngress.failure?.() ?? null;
      this._session = `failed:${(failure ?? "unknown").split(/[:\s]/)[0]}`;
      const direct = this._answer?.ok ? this._answer.direct : null;
      if (direct && !own && !mixedContent(location.protocol, direct)) {
        this._ingressFailed = true; // Doshy's own address can be shown on this page: use it, as before
        this._key = undefined;
        return this._update();
      }
      // Nothing honest to fall back to (an https page cannot show an http address): say why, with the button
      if (own || !this._answer?.ok) return frame.append(this._problemNote({ ...sessionProblem(failure), detail: this._detail(this._session), retry: true }));
      this._sessionNote = sessionProblem(failure);
      this._key = undefined;
      this._update();
    });
  }

  /** The copyable detail line of a problem, from what the integration said and what this browser knows. */
  _detail(session) {
    const answer = this._answer;
    if (!answer) return `doshy: session=${session}`;
    return detailLine(answer, { session, page: location.protocol.slice(0, -1), card: CARD_VERSION });
  }

  _note(kind, head, text) {
    const note = document.createElement("div");
    note.className = `note ${kind}`;
    note.setAttribute("role", kind === "problem" ? "alert" : "status");
    const strong = document.createElement("strong");
    strong.textContent = head;
    note.append(strong, text);
    return note;
  }

  /** A problem the card can explain: what is wrong, what to do, the line to copy, and (once it has stopped asking) a button to ask again. */
  _problemNote({ head, text, detail, status, retry }) {
    const note = this._note(status ? "status" : "problem", head, text);
    if (detail) {
      const code = document.createElement("code");
      code.className = "detail";
      code.textContent = detail;
      note.append(code);
    }
    if (retry) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Try again";
      button.addEventListener("click", () => this._retryNow());
      note.append(button);
    }
    return note;
  }

  _mixedNote(url) {
    const note = this._note("problem", "Doshy cannot be shown here", "");
    const origin = new URL(url).origin;
    const where = document.createElement("span");
    where.append("This dashboard is open over https, but Doshy is at ");
    const code = document.createElement("code");
    code.textContent = origin;
    where.append(code, ", which is plain http. Browsers block that. Either serve Doshy over https (for example behind the same reverse proxy as Home Assistant) and give the card that https address, or open this dashboard over http. ");
    const link = document.createElement("a");
    link.href = DOCS_URL;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "More in the card's guide";
    where.append(link, ".");
    note.append(where);
    return note;
  }
}

if (!customElements.get("doshy-card")) customElements.define("doshy-card", DoshyCard);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "doshy-card")) {
  window.customCards.push({
    type: "doshy-card",
    name: "Doshy",
    description: "Your Doshy 3D home as a card (the whole house or one room, view-only or tap to switch devices), or one of your Doshy mobile dashboards.",
    preview: false,
    documentationURL: DOCS_URL,
  });
}
