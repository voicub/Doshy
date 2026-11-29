import { FakeBase } from '@test/support/fake-base';
import type { DeleteBody, EventInput } from '@/features/calendar/domain/calendar-input.utils';
import type {
  ICalendarClient,
  IsoRange,
} from '@/features/calendar/domain/calendar.http.repository.interface';
import type {
  CalendarEvents,
  CalendarList,
  StoredEvent,
} from '@/features/calendar/domain/calendar.model';

/**
 * In-memory calendar routes: set `calendarList`, `haData` (raw events per entity) and `failedEntities` to script Home Assistant; the dashboard's own
 * events live in `local` and `addLocal` / `removeLocal` change them like the real routes. A removed HA event leaves its calendar.
 */
export class FakeCalendarClient extends FakeBase<keyof ICalendarClient> implements ICalendarClient {
  calendarList: CalendarList = { calendars: [] };
  haData: Record<string, unknown[]> = {};
  failedEntities: string[] = [];
  local: StoredEvent[] = [];

  async calendars(): Promise<CalendarList> {
    await this.enter('calendars', []);
    return this.calendarList;
  }

  async haEvents(entities: string[], range: IsoRange, fresh: boolean): Promise<CalendarEvents> {
    await this.enter('haEvents', [entities, range, fresh]);
    const calendars = Object.fromEntries(
      entities.filter((e) => e in this.haData).map((e) => [e, this.haData[e]]),
    );
    return { calendars, failed: this.failedEntities };
  }

  async localEvents(range: IsoRange): Promise<unknown[]> {
    await this.enter('localEvents', [range]);
    return this.local;
  }

  async addLocal(input: EventInput): Promise<void> {
    await this.enter('addLocal', [input]);
    const when = (v: string) => (input.allDay ? { date: v } : { dateTime: v });
    this.local = [
      ...this.local,
      {
        uid: `local-${this.local.length + 1}`,
        summary: input.title,
        start: when(input.start),
        end: when(input.end),
        description: input.description,
        location: input.location,
      },
    ];
  }

  async removeLocal(uid: string): Promise<void> {
    await this.enter('removeLocal', [uid]);
    this.local = this.local.filter((e) => e.uid !== uid);
  }

  async removeHa(body: DeleteBody): Promise<void> {
    await this.enter('removeHa', [body]);
    const left = (this.haData[body.entity_id] ?? []).filter(
      (e) => !(typeof e === 'object' && e !== null && 'uid' in e && e.uid === body.uid),
    );
    this.haData = { ...this.haData, [body.entity_id]: left };
  }
}
