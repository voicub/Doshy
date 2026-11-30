// The page a Doshy sidebar panel opens when Doshy runs as a Home Assistant add-on (open.html?to=/api/hassio_ingress/<token>/...). Home Assistant refuses ingress
// pages to a browser without an `ingress_session` cookie, and a plain iframe panel does not create one: this page makes sure the browser has it (through the keeper
// that Home Assistant's own page already runs), then goes to the ingress address on the same origin. If it cannot, it says so and offers the address anyway.
import { bridgeTarget } from "./doshy-ingress-session.js";

const HASS_WAIT_MS = 10000;
const target = bridgeTarget(location.search);
const msg = document.getElementById("msg");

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
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

function giveUp(text) {
  msg.textContent = `${text} `;
  if (!target) return;
  const link = document.createElement("a");
  link.href = target;
  link.textContent = "Try opening Doshy anyway";
  msg.append(link, ".");
}

async function open() {
  if (!target) return giveUp("This page opens Doshy through Home Assistant, and the address it was given is not one.");
  const hass = await waitForHass();
  if (!hass) return giveUp("Home Assistant did not answer, so Doshy could not be opened through it.");
  const config = await hass.callWS({ type: "doshy/config" }).catch(() => null);
  const keeper = window.parent.doshyIngress ?? (await import("./doshy-ingress.js")).doshyIngress;
  if (await keeper.ensure(config?.slug ?? undefined, hass)) return location.replace(target);
  giveUp("Home Assistant would not give this browser access to Doshy.");
}

void open();
