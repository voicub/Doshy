// The page a Doshy sidebar panel opens (open.html?path=/m/3%3Fembed%3D1; `?diagnose=1` shows the diagnostics instead). Home Assistant's `iframe` panel loads its address at once, so it cannot wait for
// anything: this page asks the integration where Doshy is right now (the add-on's ingress path once known, else Doshy's own address), makes sure the browser has the ingress session cookie that
// Home Assistant requires for ingress pages (through the keeper that Home Assistant's own page already runs), and goes there. When it cannot it says why in plain words, with a line to copy.
import { bridgeTarget, browserLines, detailLine, findAddress, PAUSES_MS, sessionProblem } from "./doshy-address.js";
import { mixedContent } from "./doshy-card-url.js";
import { bridgePath } from "./doshy-ingress-session.js";

const HASS_WAIT_MS = 10000;
const page = location.protocol.slice(0, -1);
const msg = document.getElementById("msg");
const detail = document.getElementById("detail");
const actions = document.getElementById("actions");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Home Assistant's frontend object, from the page that holds this panel (same origin). */
const parentHass = () => {
  try {
    return window.parent.document.querySelector("home-assistant")?.hass;
  } catch {
    return undefined;
  }
};

async function waitForHass() {
  const until = Date.now() + HASS_WAIT_MS;
  for (let hass = parentHass(); ; hass = parentHass()) {
    if (hass?.callWS || Date.now() > until) return hass;
    await sleep(200);
  }
}

/** Show a sentence (`head` in bold, then `text`), the lines to copy, and the buttons; `link` is an address to offer. */
function show({ head, text = "", lines, buttons = false, link }) {
  msg.replaceChildren();
  if (head) {
    const strong = document.createElement("strong");
    strong.textContent = head;
    msg.append(strong);
  }
  msg.append(`${text} `);
  if (link) {
    const a = document.createElement("a");
    a.href = link.href;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = link.label;
    msg.append(a, ".");
  }
  detail.hidden = !lines;
  detail.textContent = lines ?? "";
  actions.hidden = !buttons;
}

document.getElementById("retry").addEventListener("click", () => void open(true));
document.getElementById("copy").addEventListener("click", async (event) => {
  try {
    await navigator.clipboard.writeText(detail.textContent);
    event.target.textContent = "Copied";
  } catch {
    window.getSelection()?.selectAllChildren(detail); // a frame without clipboard permission: select it, the owner presses Ctrl+C
    event.target.textContent = "Selected: press Ctrl+C";
  }
});

/** What `window.doshyIngress` (the keeper Home Assistant's page runs) says, or the one of this page. */
const keeper = async () => window.parent.doshyIngress ?? (await import("./doshy-ingress.js")).doshyIngress;

async function open(first = false) {
  show({ text: "Opening Doshy..." });
  const hass = await waitForHass();
  if (!hass) {
    return show({
      head: "Home Assistant did not answer",
      text: "This page asks Home Assistant where Doshy is, and it can only do that inside Home Assistant (open Doshy from the sidebar, not this address on its own). Reload the page.",
      buttons: true,
    });
  }
  const dark = hass.themes?.darkMode;
  if (dark !== undefined) document.documentElement.style.colorScheme = dark ? "dark" : "light";
  if (new URLSearchParams(location.search).get("diagnose") === "1") return diagnose(hass);
  const path = bridgePath(location.search);
  if (path === null) return show({ head: "Doshy cannot be opened from this address", text: "The address this page was given does not name a page of Doshy. Open Doshy from the sidebar." });

  const answer = await findAddress({
    ask: (refresh) => hass.callWS(refresh ? { type: "doshy/config", refresh: true } : { type: "doshy/config" }),
    pageProtocol: location.protocol,
    sleep,
    first,
    onAnswer: (a, more, tries) => {
      if (more) show({ head: "Looking for Doshy through Home Assistant", text: `${a.problem?.head ?? "Waiting"}. Asking again (${tries} of ${PAUSES_MS.length + 1}).` });
    },
  });
  const target = bridgeTarget(answer, path);
  const lines = (session) => detailLine(answer, { session, page });
  if (!answer.ok) return show({ ...answer.problem, lines: lines("skipped"), buttons: true });
  if (!target) return show({ head: "Doshy's address is not one this page can open", text: "The integration gave an address that is neither Doshy's own nor an ingress path.", lines: lines("skipped"), buttons: true });
  if (!target.ingress) {
    if (!mixedContent(location.protocol, answer.direct)) return location.replace(target.url);
    const why = answer.problem ?? { head: "Doshy cannot be shown here", text: "Doshy is at a plain http address and this page is https, which browsers block." };
    return show({ ...why, lines: lines("skipped"), buttons: true, link: { href: target.url, label: "Open Doshy in a new tab" } });
  }
  if (await (await keeper()).ensure(answer.slug, hass)) return location.replace(target.url);
  const failure = (await keeper()).failure?.() ?? null;
  if (!mixedContent(location.protocol, answer.direct)) return location.replace(bridgeTarget({ ...answer, ingress: false }, path)?.url ?? target.url); // Doshy's own address works on this page
  show({ ...sessionProblem(failure), lines: lines(`failed:${(failure ?? "unknown").split(/[:\s]/)[0]}`), buttons: true });
}

/** `?diagnose=1`: the integration's lines (it asks Doshy now), then what only the browser can check. */
async function diagnose(hass) {
  show({ text: "Checking the connection to Doshy..." });
  let server;
  try {
    server = await hass.callWS({ type: "doshy/diagnostics" });
  } catch (error) {
    const code = error?.code ?? "no_answer";
    return show({
      head: "The diagnostics could not be read",
      text: code === "unauthorized" ? "Only administrators may open this page." : `Home Assistant answered ${code}. If this says unknown_command, the Doshy integration is not loaded: restart Home Assistant.`,
      buttons: true,
    });
  }
  const lines = [...server.lines];
  let session = "skipped";
  let probe = "not tried (no ingress address)";
  if (server.ingress === true && typeof server.url === "string") {
    const k = await keeper();
    session = (await k.ensure(server.slug ?? undefined, hass)) ? "ok" : `failed:${(k.failure?.() ?? "unknown").split(/[:\s]/)[0]}`;
    if (session === "ok") probe = await probeIngress(server.url);
  }
  const card = window.parent.customElements?.get("doshy-card") ? "loaded" : "not loaded";
  lines.push(...browserLines({ page, origin: location.origin, card, session, probe }));
  show({ head: "Doshy diagnostics", text: "Copy these lines when you ask for help. They hold no password and no token.", lines: lines.join("\n"), buttons: true });
}

/** Ask Doshy's own `/api/index` through the ingress path, as the browser would: the status, and whether the add-on tells its ingress address. */
async function probeIngress(base) {
  try {
    const res = await fetch(`${base}/api/index`, { cache: "no-store", credentials: "same-origin" });
    if (!res.ok) return `HTTP ${res.status} ${(await res.text()).slice(0, 60).replace(/\s+/g, " ")}`;
    const body = await res.json();
    return `HTTP 200, Doshy ${body.version || "unknown version"}, ingress ${body.ingress ? "reported" : "not reported"}${body.ingressError ? `, ingressError=${body.ingressError}` : ""}`;
  } catch {
    return "no answer (network error)";
  }
}

void open();
