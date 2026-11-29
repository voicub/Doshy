import { FakeBase } from '@test/support/fake-base';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { DeleteCommand } from '@/features/calendar/domain/calendar-input.utils';
import type { ICalendarGateway } from '@/features/calendar/domain/calendar.gateway.interface';
import type { CalendarEvents, HaCalendar } from '@/features/calendar/domain/calendar.model';

/** Scripted Home Assistant calendars: `calendarList` and `eventsAnswer` are what the next calls answer; a delete is recorded in `removed`. */
export class FakeCalendarGateway
  extends FakeBase<keyof ICalendarGateway>
  implements ICalendarGateway
{
  calendarList: HaCalendar[] = [];
  eventsAnswer: CalendarEvents = { calendars: {}, failed: [] };
  removed: DeleteCommand[] = [];

  async calendars(home: HaHome): Promise<HaCalendar[]> {
    await this.enter('calendars', [home]);
    return this.calendarList;
  }

  async events(
    home: HaHome,
    entities: string[],
    start: string,
    end: string,
    fresh: boolean,
  ): Promise<CalendarEvents> {
    await this.enter('events', [home, entities, start, end, fresh]);
    return this.eventsAnswer;
  }

  async remove(home: HaHome, command: DeleteCommand): Promise<void> {
    await this.enter('remove', [home, command]);
    this.removed = [...this.removed, command];
  }
}
