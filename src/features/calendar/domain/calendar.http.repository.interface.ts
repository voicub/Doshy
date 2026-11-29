import type { DeleteBody, EventInput } from './calendar-input.utils';
import type { CalendarEvents, CalendarList } from './calendar.model';

/** An ISO range as the routes take it. */
export type IsoRange = { start: string; end: string };

/**
 * The browser's way to the calendar routes. Failures: a `CalendarRefusal` when the server said no (its sentence), any other error
 * when the server could not be reached or answered badly.
 */
export interface ICalendarClient {
  /** Home Assistant's calendars (`error: true` when it could not be asked). */
  calendars(): Promise<CalendarList>;
  /** Events of HA calendars; `fresh` skips the server's cache. */
  haEvents(entities: string[], range: IsoRange, fresh: boolean): Promise<CalendarEvents>;
  /** The raw events of the dashboard's own calendar. */
  localEvents(range: IsoRange): Promise<unknown[]>;
  addLocal(input: EventInput): Promise<void>;
  removeLocal(uid: string): Promise<void>;
  removeHa(body: DeleteBody): Promise<void>;
}
