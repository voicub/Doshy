export const HA_TYPES = {
  HomeAssistantService: Symbol.for('HomeAssistantService'), // server
  /** Which home the browser is showing: the port is core's, the adapter (it follows the plan on screen) is bound by the homes feature. Browser. */
  HomeScope: Symbol.for('HomeScope'),
};

/** The header the server reads (`HOME_HEADER` in ha-server.utils.ts, lower case there; written out here because that file is server only). */
export const HOME_HEADER = 'X-Doshy-Home';
