import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';

// The global default Look for every native card, chosen once in the integration's options (Settings > Devices & services > Doshy > Configure) and read through the websocket
// command `doshy/card_defaults`. A card's own `look:` is laid over it. Asked once per page; a missing command (an older integration) or a failure leaves the built-in default.

let look: unknown;
let asked = false;
const listeners = new Set<() => void>();

export const defaultsLook = (): unknown => look;

/** Called when the defaults arrive, so cards repaint. Returns the unsubscribe. */
export function onDefaults(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function loadDefaults(hass: Hass): void {
  if (asked) return;
  asked = true;
  hass
    .callWS<{ look?: unknown }>({ type: 'doshy/card_defaults' })
    .then((r) => {
      look = r?.look;
      listeners.forEach((cb) => cb());
    })
    .catch(() => undefined);
}
