import { FakeBase } from '@test/support/fake-base';
import { HttpError } from '@/core/services/http/http.errors';
import type { DbScope } from '@/core/services/db/database.service.interface';
import { checkEventInput } from '@/features/calendar/domain/calendar-input.utils';
import type { StoredEvent } from '@/features/calendar/domain/calendar.model';
import type { ICalendarEventsRepository } from '@/features/calendar/domain/calendar-events.repository.interface';

/** In-memory events of the dashboard calendar: ids are generated, a bad event is refused like the SQLite repository does, a list keeps the stored order. */
export class FakeCalendarEventsRepository
  extends FakeBase<keyof ICalendarEventsRepository>
  implements ICalendarEventsRepository
{
  events: StoredEvent[] = [];

  list(scope: DbScope, startMs: number, endMs: number): StoredEvent[] {
    this.record('list', [scope, startMs, endMs]);
    const at = (w: StoredEvent['start']) =>
      Date.parse('date' in w ? `${w.date}T00:00:00Z` : w.dateTime);
    return this.events.filter((e) => at(e.start) < endMs && at(e.end) > startMs);
  }

  add(scope: DbScope, raw: unknown, now?: number): StoredEvent {
    this.record('add', [scope, raw, now]);
    const c = checkEventInput(raw);
    if (!c.ok) throw new HttpError(400, 'bad_event', c.error);
    const { value: v } = c;
    const when = (s: string) => (v.allDay ? { date: s } : { dateTime: s });
    const event: StoredEvent = {
      uid: `id-${this.events.length + 1}`,
      summary: v.title,
      start: when(v.start),
      end: when(v.end),
      description: v.description,
      location: v.location,
    };
    this.events = [...this.events, event];
    return event;
  }

  remove(scope: DbScope, id: string): boolean {
    this.record('remove', [scope, id]);
    const had = this.events.some((e) => e.uid === id);
    this.events = this.events.filter((e) => e.uid !== id);
    return had;
  }
}
