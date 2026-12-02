import type { EventsRequest, EventsWire } from './events.model';

/** The browser side of GET /api/ha/logbook. */
export interface IEventsRepository {
  load(req: EventsRequest, signal?: AbortSignal): Promise<EventsWire>;
}
