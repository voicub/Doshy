import type { DbScope } from '@/core/services/db/database.service.interface';
import type { CalendarEvents, CalendarList, StoredEvent } from './calendar.model';

/** `?entity=...&start=&end=&fresh` of a request for Home Assistant's events. */
export type EventsQuery = {
  entities: string[];
  start: string | null;
  end: string | null;
  fresh: boolean;
};

export type EventsAnswer = ({ ok: true } & CalendarEvents) | { ok: false; error: string };
export type RemoveAnswer = { ok: true } | { ok: false; status: 400 | 502; error: string };

/** What the calendar routes need. Unknown homes and a token to enter again throw HttpError (the route answers with its status). */
export interface ICalendarUseCase {
  /** Home Assistant's calendars of the home the request is about; `error: true` (and an empty list) when it cannot be asked. */
  calendars(req: Request): Promise<CalendarList>;
  /** Events of one or more HA calendars in a range (at most 100 days). A bad query is a plain refusal (`ok: false`). */
  events(req: Request, query: EventsQuery): Promise<EventsAnswer>;
  /** Deletes an event of an HA calendar from a request body. A bad body is a 400 refusal, a failing Home Assistant a plain 502 sentence. */
  removeHaEvent(req: Request, body: unknown): Promise<RemoveAnswer>;
  /** The dashboard calendar's events in a range (`start`, `end` as sent). Throws HttpError 400 for a bad range. */
  listLocal(scope: DbScope, start: string | null, end: string | null): StoredEvent[];
  addLocal(scope: DbScope, body: unknown): StoredEvent;
  /** Throws HttpError 404 when there is no such event. */
  removeLocal(scope: DbScope, id: string): void;
}
