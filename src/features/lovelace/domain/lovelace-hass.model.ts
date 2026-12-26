// The slice of Home Assistant's frontend `hass` object the Doshy cards read. Home Assistant gives the cards a much bigger object; only what is named here is used, so the
// cards (and their tests, which pass a plain object) depend on very little. Pure types.

export type HassEntity = {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed?: string;
  last_updated?: string;
};
export type HassStates = Record<string, HassEntity>;

export type HassUser = { id: string; name?: string; is_admin?: boolean; is_owner?: boolean };

export type HassUnsub = () => void;

export type Hass = {
  states: HassStates;
  themes?: { darkMode?: boolean; theme?: string };
  /** the theme this user picked (a name, or a primary and accent colour of their own) */ selectedTheme?: unknown;
  user?: HassUser;
  language?: string;
  locale?: { language?: string; number_format?: string; time_format?: string };
  config?: {
    unit_system?: { temperature?: string; length?: string };
    time_zone?: string;
    currency?: string;
  };
  entities?: Record<
    string,
    { entity_id: string; area_id?: string; device_id?: string; name?: string }
  >;
  areas?: Record<string, { area_id: string; name: string }>;
  connection?: {
    subscribeMessage<T>(cb: (msg: T) => void, msg: Record<string, unknown>): Promise<HassUnsub>;
  };
  callService(
    domain: string,
    service: string,
    data?: Record<string, unknown>,
    target?: Record<string, unknown>,
  ): Promise<unknown>;
  callWS<T>(msg: Record<string, unknown>): Promise<T>;
  /** Home Assistant 2024.1 and newer: the state as the user's language and settings word it */ formatEntityState?(
    st: HassEntity,
  ): string;
};

/** One point of a Home Assistant history or statistics answer, after `series.utils` has read it: time in ms, a finite value. */
export type SeriesPoint = { t: number; v: number };
