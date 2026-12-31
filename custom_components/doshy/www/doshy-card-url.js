// From the card's settings to the address of the Doshy page to show. No DOM and no Home Assistant here, so Node can test it
// (scripts/doshy-card.test.mjs). The card (doshy-card.js) and its editor import it.

const PLAN_ID = /^[A-Za-z0-9_-]+$/;
const MAX_ROOM_NAME = 80;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const MIN_PX = 100;
const MAX_PX = 3000;
const MAX_RATIO_PART = 1000;
const DEFAULT_RATIO = "16 / 9";
const DEFAULT_MOBILE_PX = 560; // a mobile dashboard is a tall column of cards, not a wide picture
const MOBILE_ID = /^mobile:([1-9]\d{0,8})$/;
// Doshy as a Home Assistant add-on is served by Home Assistant at this path, on the page's own origin (ingress, docs/home-assistant.md): the only relative base accepted.
const INGRESS_BASE = /^\/api\/hassio_ingress\/[A-Za-z0-9_-]{1,128}\/?$/;
// What Home Assistant and its Supervisor answer, as plain text, when an ingress page cannot be served (aiohttp's `<status>: <reason>`).
const INGRESS_ERRORS = {
  401: ["Home Assistant did not accept this browser's session for Doshy", "Reload the dashboard. If it stays like this, open the Doshy add-on from the sidebar once."],
  403: ["Doshy is for administrators only in Home Assistant", "The Doshy add-on is set to open for administrators only. Use another account, or change that on the add-on page."],
  502: ["Doshy is not running", "Start the Doshy add-on (Settings, Add-ons) and reload the dashboard."],
  503: ["Doshy is not running", "Start the Doshy add-on (Settings, Add-ons) and reload the dashboard."],
};

const fail = (field, reason) => ({ ok: false, field, reason });

/**
 * The height of the card as `{ kind: "px", px }` or `{ kind: "ratio", ratio }` (a CSS `aspect-ratio` value), or null when it is not a usable height.
 * Accepts 400, "400", "400px", "16/9", "16 / 9" and "1.5/1". Nothing set means 16 / 9 (a mobile dashboard: 560 pixels).
 */
export function normalizeHeight(value, mobile = false) {
  if (value === undefined || value === null || value === "") return mobile ? { kind: "px", px: DEFAULT_MOBILE_PX } : { kind: "ratio", ratio: DEFAULT_RATIO };
  const px = (n) => (Number.isFinite(n) && n >= MIN_PX && n <= MAX_PX ? { kind: "px", px: Math.round(n) } : null);
  if (typeof value === "number") return px(value);
  if (typeof value !== "string") return null;
  const text = value.trim().toLowerCase();
  const pixels = /^(\d+(?:\.\d+)?)(?:px)?$/.exec(text);
  if (pixels) return px(Number(pixels[1]));
  const ratio = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(text);
  if (!ratio) return null;
  const [w, h] = [Number(ratio[1]), Number(ratio[2])];
  return w > 0 && h > 0 && w <= MAX_RATIO_PART && h <= MAX_RATIO_PART ? { kind: "ratio", ratio: `${w} / ${h}` } : null;
}

/** The view the card asks for: null for the whole 3D plan (`3d`, `overview`, nothing set), `{ room }` for one room, `{ rack }` for a rack (its name, "" for the first rack of the plan), or undefined when the text is not a view. */
function parseView(value) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  if (text === "3d" || text === "overview") return null;
  if (/^rack$/i.test(text)) return { rack: "" };
  const kind = /^(room|rack):/i.exec(text)?.[1].toLowerCase();
  if (!kind) return undefined;
  const name = text.slice(kind.length + 1).trim();
  if (name.length > MAX_ROOM_NAME || CONTROL_CHARS.test(name)) return undefined;
  return kind === "rack" ? { rack: name } : name ? { room: name } : undefined;
}

/** What the card's `dashboard` asks for: `{ mobile: <id> }` for `mobile:<id>`, null for the 3D plan (`3d`, nothing set), undefined when the text is neither. */
function parseDashboard(value) {
  if (value === undefined || value === null || value === "" || value === "3d") return null;
  const m = typeof value === "string" ? MOBILE_ID.exec(value.trim()) : null;
  return m ? { mobile: m[1] } : undefined;
}

/** `lazy`: true waits for a tap on "Show 3D" everywhere, "phone" only on a narrow screen (`narrow`), false or nothing never. */
export function waitsForTap(config, narrow) {
  const lazy = config?.lazy;
  return lazy === true || (lazy === "phone" && narrow === true);
}

/** Loopback addresses count as safe for a page over https: browsers do not block them as mixed content. */
function isLoopback(hostname) {
  return hostname === "localhost" || hostname === "[::1]" || /^127(?:\.\d{1,3}){3}$/.test(hostname);
}

/** True when a page opened over https would have its Doshy frame blocked by the browser (a plain http address that is not this very computer). */
export function mixedContent(pageProtocol, url) {
  if (pageProtocol !== "https:") return false;
  try {
    const u = new URL(url);
    return u.protocol === "http:" && !isLoopback(u.hostname);
  } catch {
    return false;
  }
}

/** The address as `{ address: URL, ingress: boolean }`, or null. `origin` is the page's own: an ingress path (`/api/hassio_ingress/<token>`) is resolved against it. */
function parseAddress(raw, origin) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const text = raw.trim();
  try {
    if (INGRESS_BASE.test(text)) {
      const page = parseAddress(origin); // the page's own origin, which must itself be a plain http(s) address
      return page && !page.ingress ? { address: new URL(text, page.address), ingress: true } : null;
    }
    const u = new URL(text);
    // a login inside the address would be handed to every browser that opens the dashboard
    return (u.protocol === "http:" || u.protocol === "https:") && !u.username && !u.password ? { address: u, ingress: false } : null;
  } catch {
    return null;
  }
}

/** For a frame of an ingress page that Home Assistant could not serve: `{ head, text }` to show instead, or null when the page's text is not such an error. */
export function ingressProblem(bodyText) {
  const m = /^(401|403|502|503): /.exec(String(bodyText ?? "").trim());
  return m ? { head: INGRESS_ERRORS[m[1]][0], text: INGRESS_ERRORS[m[1]][1] } : null;
}

/**
 * The address for the iframe, or the reason there is none.
 * `config`: the card's YAML (`url`, `dashboard`, `plan`, `view`, `kiosk`, `interactive`, `theme`, `height`; see docs/lovelace-card.md).
 * `defaultUrl`: the address the integration is set up with. `dark`: whether Home Assistant is in a dark theme (undefined: unknown).
 * `pageProtocol`: `location.protocol` of the page the card is on. `origin`: `location.origin`, which an ingress path (the integration's answer when Doshy is an add-on) is resolved against.
 * Returns `{ ok: true, url, mixed, mobile, interactive, ingress }` (`ingress`: the address is Home Assistant's own, so the browser needs an ingress session before the frame loads; `mobile`: it is a mobile dashboard, which taps are meant for: `interactive` is then true unless the card says false) or `{ ok: false, field, reason }` (reason in plain English, for the card to show).
 */
export function buildEmbedUrl(config, { defaultUrl, dark, pageProtocol, origin } = {}) {
  const c = config && typeof config === "object" ? config : {};
  const rawUrl = c.url === undefined || c.url === "" ? defaultUrl : c.url;
  if (rawUrl === undefined || rawUrl === null || rawUrl === "") return fail("url", "No Doshy address yet. Set up the Doshy integration, or give the card a url.");
  const parsed = parseAddress(rawUrl, origin);
  if (!parsed) return fail("url", "The Doshy address must start with http:// or https:// and must not contain a user name or password.");
  const { address, ingress } = parsed;

  const dashboard = parseDashboard(c.dashboard);
  if (dashboard === undefined) return fail("dashboard", "The dashboard must be 3d or mobile:<number>, the number of a mobile dashboard in Doshy (the editor lists them).");
  const mobile = dashboard !== null;

  if (normalizeHeight(c.height, mobile) === null) return fail("height", `The height must be ${MIN_PX} to ${MAX_PX} pixels (400) or a ratio (16/9).`);
  const theme = c.theme === undefined || c.theme === "auto" ? null : c.theme;
  if (theme !== null && theme !== "dark" && theme !== "light") return fail("theme", "The theme must be auto, dark or light.");
  if (c.lazy !== undefined && c.lazy !== true && c.lazy !== false && c.lazy !== "phone") return fail("lazy", "The lazy setting must be true, false or phone.");
  const wanted = theme ?? (dark === undefined ? null : dark ? "dark" : "light");
  address.hash = "";

  if (mobile) {
    // /m/<id> of Doshy; no plan, view or 3D taps here. kiosk:false keeps the dashboard's own header (its switcher and menu).
    address.pathname = `${address.pathname.replace(/\/+$/, "")}/m/${dashboard.mobile}`;
    if (c.kiosk !== false) address.searchParams.set("embed", "1");
    if (wanted !== null) address.searchParams.set("theme", wanted);
    const url = address.toString();
    return { ok: true, url, mixed: mixedContent(pageProtocol, url), mobile: true, interactive: c.interactive !== false, ingress };
  }

  const plan = c.plan === undefined || c.plan === null || c.plan === "" ? null : String(c.plan);
  if (plan !== null && !PLAN_ID.test(plan)) return fail("plan", "The plan is the number in the plan's link (?plan=2). Use letters, digits, - and _ only.");

  const view = parseView(c.view);
  if (view === undefined) return fail("view", "The view must be 3d, overview, room:<room name>, rack or rack:<rack name>.");
  if (c.panel !== undefined && typeof c.panel !== "boolean") return fail("panel", "The panel setting must be true or false.");
  if (c.exploded !== undefined && c.exploded !== null && typeof c.exploded !== "boolean" && !(typeof c.exploded === "number" && c.exploded >= 0 && c.exploded <= 1)) return fail("exploded", "The exploded setting must be true, false or an amount from 0 to 1.");

  if (ingress) address.pathname = `${address.pathname.replace(/\/+$/, "")}/`; // Home Assistant answers 404 for /api/hassio_ingress/<token>?embed=1 and 200 with the slash
  const embed = c.kiosk !== false; // no chrome is the point of the card
  if (embed) {
    address.searchParams.set("embed", "1");
    if (c.interactive === true) address.searchParams.set("interactive", "1");
    if (view?.room) address.searchParams.set("view", `room:${view.room}`);
    else if (view?.rack !== undefined) {
      address.searchParams.set("view", view.rack ? `rack:${view.rack}` : "rack");
      if (c.panel === true) address.searchParams.set("panel", "1");
    } else if (typeof c.view === "string" && c.view.trim() === "overview") address.searchParams.set("view", "overview");
    // the house lifted apart: true is Doshy's own amount ("1"), a number the amount itself ("0.80", two decimals so that 1 is the full explosion and not "on")
    if (c.exploded === true) address.searchParams.set("exploded", "1");
    else if (typeof c.exploded === "number" && c.exploded > 0) address.searchParams.set("exploded", c.exploded.toFixed(2));
  }
  if (plan !== null) address.searchParams.set("plan", plan);
  if (wanted !== null) address.searchParams.set("theme", wanted);
  const url = address.toString();
  return { ok: true, url, mixed: mixedContent(pageProtocol, url), mobile: false, interactive: c.interactive === true, ingress };
}
