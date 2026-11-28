import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { HaState } from './map-zones.utils';

/** The server's two ways into one Home Assistant for the Map: its REST states and the WebSocket commands. */
export interface IMapGateway {
  /** Refuses an extra home whose address is not allowed (throws HttpError), before any socket opens. */
  allow(home: HaHome): Promise<void>;
  /** Every entity state of the home. Throws MapError 502 when Home Assistant cannot be asked. */
  states(home: HaHome): Promise<HaState[]>;
  /** Sends one command and resolves with Home Assistant's result. Only the whitelisted zone/* and person/* commands leave: anything else is refused with MapError 500. */
  run(home: HaHome, command: Record<string, unknown>): Promise<unknown>;
}
