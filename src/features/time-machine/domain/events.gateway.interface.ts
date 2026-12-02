import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { EventsWire } from './events.model';

/** Server only: Home Assistant's logbook over its websocket API (`logbook/get_events`). Read only. */
export interface IEventsGateway {
  load(home: HaHome, entities: string[], from: number, to: number): Promise<EventsWire>;
}
