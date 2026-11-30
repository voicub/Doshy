// The browser side of the ingress session (the rules are in doshy-ingress-session.js). Home Assistant loads this file on every page through doshy-card.js, so
// `window.doshyIngress` exists by the time a Doshy card or the bridge page (open.html) needs a session cookie; it is one keeper for the whole page.
import { cookieText, createSessionKeeper } from "./doshy-ingress-session.js";

const homeAssistantHass = () => document.querySelector("home-assistant")?.hass;

function createKeeper() {
  const keeper = createSessionKeeper({
    getHass: homeAssistantHass,
    writeCookie: (session) => {
      const text = cookieText(session, location.protocol === "https:");
      if (!text) return false;
      document.cookie = text;
      return true;
    },
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    every: (fn, ms) => {
      const id = setInterval(fn, ms);
      return () => clearInterval(id);
    },
  });
  // The minute timer does not run while a device sleeps: look at the session as soon as the page can be seen again (Home Assistant's own panel does the same).
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void keeper.refresh();
  });
  return keeper;
}

/** `ensure(slug, hass)` resolves true once the browser holds a fresh ingress session cookie, false when it could not be made; it never rejects. */
export const doshyIngress = (window.doshyIngress ??= createKeeper());
