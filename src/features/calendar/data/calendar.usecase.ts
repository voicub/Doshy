import { inject, injectable } from 'inversify';
import type { DbScope } from '@/core/services/db/database.service.interface';
import { badRequest } from '@/core/services/db/validate.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { HaHome, IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import { errorMessage } from '@/core/utils/guards.utils';
import { isCalendarEntity, validateDelete } from '@/features/calendar/domain/calendar-input.utils';
import type { ICalendarEventsRepository } from '@/features/calendar/domain/calendar-events.repository.interface';
import type { ICalendarGateway } from '@/features/calendar/domain/calendar.gateway.interface';
import type { CalendarList, StoredEvent } from '@/features/calendar/domain/calendar.model';
import { CALENDAR_TYPES } from '@/features/calendar/domain/calendar.types';
import type {
  EventsAnswer,
  EventsQuery,
  ICalendarUseCase,
  RemoveAnswer,
} from '@/features/calendar/domain/calendar.usecase.interface';
import { checkRange } from '@/features/calendar/domain/calendar.utils';

const MAX_ENTITIES = 20;

/** Checks what a request carries, then asks the repository or the gateway: the calendar routes only read the request and shape the reply. */
@injectable()
export class CalendarUseCase implements ICalendarUseCase {
  constructor(
    @inject(CALENDAR_TYPES.EventsRepository) private readonly repository: ICalendarEventsRepository,
    @inject(CALENDAR_TYPES.Gateway) private readonly gateway: ICalendarGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
  ) {}

  async calendars(req: Request): Promise<CalendarList> {
    try {
      return { calendars: await this.gateway.calendars(this.ha.resolve(req)) };
    } catch (e) {
      if (e instanceof HttpError) throw e;
      console.error('calendar list:', errorMessage(e));
      return { calendars: [], error: true };
    }
  }

  async events(req: Request, query: EventsQuery): Promise<EventsAnswer> {
    const entities = [...new Set(query.entities.flatMap((e) => e.split(',')))].sort();
    if (!entities.length || entities.length > MAX_ENTITIES || !entities.every(isCalendarEntity))
      return { ok: false, error: 'entity must be one or more calendar entities' };
    const range = checkRange(query.start, query.end);
    if (!range.ok) return { ok: false, error: range.error };
    const [start, end] = [new Date(range.start).toISOString(), new Date(range.end).toISOString()];
    let home: HaHome;
    try {
      home = this.ha.resolve(req);
    } catch (e) {
      if (e instanceof HttpError) throw e;
      entities.forEach(() => console.error('calendar events:', errorMessage(e))); // not set up: every calendar fails, as it would one by one
      return { ok: true, calendars: {}, failed: entities };
    }
    return { ok: true, ...(await this.gateway.events(home, entities, start, end, query.fresh)) };
  }

  async removeHaEvent(req: Request, body: unknown): Promise<RemoveAnswer> {
    const v = validateDelete(body);
    if (!v.ok) return { ok: false, status: 400, error: v.error };
    try {
      await this.gateway.remove(this.ha.resolve(req), v.value);
      return { ok: true };
    } catch (e) {
      if (e instanceof HttpError) throw e;
      console.error('calendar delete:', errorMessage(e));
      return { ok: false, status: 502, error: 'Home Assistant could not delete that event.' };
    }
  }

  listLocal(scope: DbScope, start: string | null, end: string | null): StoredEvent[] {
    const r = checkRange(start, end);
    if (!r.ok) throw badRequest(r.error);
    return this.repository.list(scope, r.start, r.end);
  }

  addLocal(scope: DbScope, body: unknown): StoredEvent {
    return this.repository.add(scope, body);
  }

  removeLocal(scope: DbScope, id: string): void {
    if (!this.repository.remove(scope, id)) throw new HttpError(404, 'not_found', 'That event is not here.');
  }
}
