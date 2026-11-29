import type { DbScope } from '@/core/services/db/database.service.interface';
import type { StoredEvent } from './calendar.model';

/** The dashboard's own calendar: events kept in the database so the calendar works even when Home Assistant has none. */
export interface ICalendarEventsRepository {
  /**
   * Events touching `[startMs, endMs)`. All-day events are compared by their UTC-midnight dates one day wider on each side (the browser's
   * zone is unknown here); the reader drops the ones that do not really touch a shown day.
   */
  list(scope: DbScope, startMs: number, endMs: number): StoredEvent[];
  /** Checks and stores a new event. Throws HttpError 400 with a plain sentence for a bad event, 413 when the calendar is full. `now` is the clock. */
  add(scope: DbScope, raw: unknown, now?: number): StoredEvent;
  /** Removes an event; false when there is none with that id. */
  remove(scope: DbScope, id: string): boolean;
}
