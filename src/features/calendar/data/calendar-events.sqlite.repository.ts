import { randomUUID } from 'node:crypto';
import { inject, injectable } from 'inversify';
import { checkEventInput } from '@/features/calendar/domain/calendar-input.utils';
import { MAX_EVENTS } from '@/features/calendar/domain/calendar.constants';
import type { StoredEvent } from '@/features/calendar/domain/calendar.model';
import type { ICalendarEventsRepository } from '@/features/calendar/domain/calendar-events.repository.interface';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';
import { DB_TYPES } from '@/core/services/db/db.types';
import { HttpError } from '@/core/services/http/http.errors';
import { all, one, run } from '@/core/services/db/sql.utils';

const MAX_LISTED = 1000;
const DAY_MS = 86_400_000;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const shape = (r: Record<string, unknown>): StoredEvent => {
  const allDay = r.all_day === 1;
  const [start, end] = [String(r.start_at), String(r.end_at)];
  return {
    uid: String(r.id),
    summary: String(r.title),
    start: allDay ? { date: start } : { dateTime: start },
    end: allDay ? { date: end } : { dateTime: end },
    description: String(r.description),
    location: String(r.location),
  };
};

/** The dashboard's own calendar: rows of `events`, so the calendar works even when Home Assistant has none. */
@injectable()
export class CalendarEventsSqliteRepository implements ICalendarEventsRepository {
  constructor(@inject(DB_TYPES.DatabaseService) private readonly database: IDatabaseService) {}

  list(scope: DbScope, startMs: number, endMs: number): StoredEvent[] {
    return all(
      this.database.open(scope),
      `SELECT * FROM events WHERE (all_day = 0 AND start_ms < ? AND end_ms > ?) OR (all_day = 1 AND start_ms < ? AND end_ms > ?) ORDER BY start_ms, id LIMIT ${MAX_LISTED}`,
      endMs,
      startMs,
      endMs + DAY_MS,
      startMs - DAY_MS,
    ).map(shape);
  }

  add(scope: DbScope, raw: unknown, now = Date.now()): StoredEvent {
    const c = checkEventInput(raw);
    if (!c.ok) throw new HttpError(400, 'bad_event', c.error);
    const e = c.value;
    const db = this.database.open(scope);
    if (Number(one(db, 'SELECT COUNT(*) AS n FROM events')?.n ?? 0) >= MAX_EVENTS)
      throw new HttpError(413, 'full', 'There is no room for more events. Delete some old ones first.');
    const id = randomUUID();
    const [startMs, endMs] = e.allDay
      ? [Date.parse(`${e.start}T00:00:00Z`), Date.parse(`${e.end}T00:00:00Z`)]
      : [Date.parse(e.start), Date.parse(e.end)];
    run(
      db,
      'INSERT INTO events (id, title, description, location, all_day, start_at, end_at, start_ms, end_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id,
      e.title,
      e.description,
      e.location,
      e.allDay ? 1 : 0,
      e.start,
      e.end,
      startMs,
      endMs,
      now,
    );
    return shape({
      id,
      title: e.title,
      description: e.description,
      location: e.location,
      all_day: e.allDay ? 1 : 0,
      start_at: e.start,
      end_at: e.end,
    });
  }

  remove(scope: DbScope, id: string): boolean {
    if (!ID_RE.test(id)) return false;
    return Number(run(this.database.open(scope), 'DELETE FROM events WHERE id = ?', id).changes) > 0;
  }
}
