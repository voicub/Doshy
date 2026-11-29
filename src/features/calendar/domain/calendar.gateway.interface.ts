import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { DeleteCommand } from './calendar-input.utils';
import type { CalendarEvents, HaCalendar } from './calendar.model';

/** Home Assistant's calendars. Lists and events are kept 20 s per home; a delete goes over HA's WebSocket (its REST API cannot). */
export interface ICalendarGateway {
  /** The calendars of a home (at most 50; empty when the calendar integration is not installed). Throws a plain Error when HA cannot be asked. */
  calendars(home: HaHome): Promise<HaCalendar[]>;
  /** The events of already validated calendar entities in an ISO range. `fresh` skips the cache (right after a change). A calendar that fails is listed in `failed`. */
  events(
    home: HaHome,
    entities: string[],
    start: string,
    end: string,
    fresh: boolean,
  ): Promise<CalendarEvents>;
  /** Deletes an event. Rejects with a plain Error ("Home Assistant could not delete the event") when HA refuses. */
  remove(home: HaHome, command: DeleteCommand): Promise<void>;
}
