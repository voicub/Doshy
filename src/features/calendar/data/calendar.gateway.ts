// Home Assistant's calendars: the list, the events of some calendars in a range, and deleting an event over the WebSocket. Read only except the delete.
import { inject, injectable } from 'inversify';
import { MAX_HOMES } from '@/core/services/home-assistant/ha-connections.utils';
import type { HaFetch } from '@/core/services/home-assistant/ha-call.utils';
import { haProblem } from '@/core/services/home-assistant/ha-log-throttle.utils';
import { HaWebSocket, allowHome } from '@/core/services/home-assistant/ha-server.utils';
import { wsCommand } from '@/core/services/home-assistant/ha-ws-command.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { HaHome, IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { isRecord } from '@/core/utils/guards.utils';
import { ttlCache } from '@/core/utils/ttl-cache.utils';
import { isCalendarEntity, type DeleteCommand } from '@/features/calendar/domain/calendar-input.utils';
import type { CalendarEvents, HaCalendar } from '@/features/calendar/domain/calendar.model';
import type { ICalendarGateway } from '@/features/calendar/domain/calendar.gateway.interface';

const CACHE_MS = 20_000;
const MAX_CALENDARS = 50;
const MAX_CACHE = 100; // calendar x range
const MAX_EVENTS = 500;
const FIELDS = ['summary', 'description', 'location', 'uid', 'recurrence_id', 'rrule'] as const;

/** Only the fields we use, only text and date objects: nothing else HA sends goes on to the browser. */
export function pick(raw: unknown): Record<string, unknown> | null {
  if (!isRecord(raw)) return null;
  const out: Record<string, unknown> = {};
  for (const f of FIELDS) if (typeof raw[f] === 'string') out[f] = raw[f];
  for (const f of ['start', 'end'] as const) {
    const w = raw[f];
    if (typeof w === 'string') out[f] = w;
    else if (isRecord(w)) {
      const { date, dateTime } = w;
      out[f] = typeof date === 'string' ? { date } : typeof dateTime === 'string' ? { dateTime } : undefined;
    }
  }
  return out.start === undefined ? null : out;
}

@injectable()
export class CalendarGateway implements ICalendarGateway {
  private readonly listCache = ttlCache<HaCalendar[]>(CACHE_MS, MAX_HOMES + 1); // one entry per home
  // One entry per home, calendar and range: a calendar that fails is not kept (the next look retries it) while the others stay cached,
  // and browsers asking together share one request to HA.
  private readonly eventCache = ttlCache<unknown[]>(CACHE_MS, MAX_CACHE);

  constructor(@inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService) {}

  calendars(home: HaHome): Promise<HaCalendar[]> {
    return this.listCache.get(home.id, () => this.loadCalendars(this.ha.fetchOf(home)));
  }

  async events(home: HaHome, entities: string[], start: string, end: string, fresh: boolean): Promise<CalendarEvents> {
    const fetchHa = this.ha.fetchOf(home);
    const results = await Promise.allSettled(
      entities.map((e) => this.eventCache.get(`${home.id}|${e}|${start}|${end}`, () => loadEvents(fetchHa, e, start, end), { fresh })),
    );
    const body: CalendarEvents = { calendars: {}, failed: [] };
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') body.calendars[entities[i]] = r.value;
      else {
        haProblem('calendar events', r.reason); // one line for the calendars that fail together; `failed` says which
        body.failed.push(entities[i]);
      }
    });
    return body;
  }

  async remove(home: HaHome, command: DeleteCommand): Promise<void> {
    await allowHome(home);
    await wsCommand(home.baseUrl, home.token, HaWebSocket, command, 'Home Assistant could not delete the event');
  }

  private async loadCalendars(fetchHa: HaFetch): Promise<HaCalendar[]> {
    const res = await fetchHa('calendars', { signal: AbortSignal.timeout(8000) });
    if (res.status === 404) return []; // the calendar integration is not installed in HA
    if (!res.ok) throw new Error(`Home Assistant HTTP ${res.status}`);
    const raw: unknown = await res.json();
    const list: HaCalendar[] = [];
    for (const c of Array.isArray(raw) ? raw : []) {
      if (!isRecord(c) || !isCalendarEntity(c.entity_id)) continue;
      const { entity_id, name } = c;
      list.push({ entity_id, name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 100) : entity_id });
    }
    return list.slice(0, MAX_CALENDARS);
  }
}

async function loadEvents(fetchHa: HaFetch, entity: string, start: string, end: string): Promise<unknown[]> {
  const res = await fetchHa(`calendars/${entity}?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Home Assistant HTTP ${res.status}`); // no entity name: the same failure of several calendars is one log line
  const raw: unknown = await res.json();
  return (Array.isArray(raw) ? raw : []).flatMap((e) => pick(e) ?? []).slice(0, MAX_EVENTS);
}
