import type { CallResult } from '@/core/services/home-assistant/home-assistant.service.interface';

/** One entity as Home Assistant reports it. */
export type EntityReading = { state: string; attributes: Record<string, unknown> };

/**
 * Home Assistant for one plan's home, as the dawn rule uses it: read the state of a few entities, and the only two commands it may send,
 * `cover.close_cover` and `cover.open_cover`, through the same validated service allowlist as POST /api/ha/service.
 */
export interface ICurtainHomeLink {
  /** The current state of each entity (a missing one is just absent from the result). Throws when Home Assistant cannot be asked or answers badly. */
  read(ids: string[]): Promise<Map<string, EntityReading>>;
  command(action: 'close' | 'open', entity: string): Promise<CallResult>;
}

export interface ICurtainHomeGateway {
  /** Is the built-in home set up (HA_URL and HA_TOKEN)? */
  hasMainHome(): boolean;
  /** Is there any Home Assistant to talk to at all (the built-in one or an extra home)? The loop only starts then. */
  configured(): boolean;
  /** Home Assistant for the home the plan shows; null when that home is not set up (the main one without HA_URL / HA_TOKEN). Throws when an extra home cannot be used. */
  connect(dashboardId: number): ICurtainHomeLink | null;
}
