import { injectable } from 'inversify';
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import { REQUEST_TIMEOUT_MS, within } from '@/core/utils/request-timeout.utils';
import type { DeleteBody, EventInput } from '@/features/calendar/domain/calendar-input.utils';
import { CALENDAR_UNREACHABLE } from '@/features/calendar/domain/calendar.constants';
import { CalendarRefusal } from '@/features/calendar/domain/calendar.errors';
import type { ICalendarClient, IsoRange } from '@/features/calendar/domain/calendar.http.repository.interface';
import type { CalendarEvents, CalendarList } from '@/features/calendar/domain/calendar.model';

async function getJson<T>(url: string): Promise<T> {
  const res = await (url.startsWith('/api/ha/') ? haFetch : fetch)(url, { cache: 'no-store', signal: within(REQUEST_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** The sentence a failed request carries (our routes answer `{ error }` in plain words), else a generic one. */
async function refusal(res: Response): Promise<CalendarRefusal> {
  const body: unknown = await res.json().catch(() => null);
  const msg = body && typeof body === 'object' && 'error' in body ? body.error : undefined;
  return new CalendarRefusal(typeof msg === 'string' && msg ? msg : CALENDAR_UNREACHABLE);
}

const params = (r: IsoRange) => `start=${encodeURIComponent(r.start)}&end=${encodeURIComponent(r.end)}`;

@injectable()
export class CalendarHttpRepository implements ICalendarClient {
  calendars(): Promise<CalendarList> {
    return getJson<CalendarList>('/api/ha/calendar/list');
  }

  haEvents(entities: string[], range: IsoRange, fresh: boolean): Promise<CalendarEvents> {
    return getJson<CalendarEvents>(`/api/ha/calendar/events?${entities.map((e) => `entity=${e}`).join('&')}&${params(range)}${fresh ? '&fresh=1' : ''}`);
  }

  async localEvents(range: IsoRange): Promise<unknown[]> {
    return (await getJson<{ events: unknown[] }>(`/api/db/events?${params(range)}`)).events;
  }

  async addLocal(input: EventInput): Promise<void> {
    const res = await fetch('/api/db/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: within(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw await refusal(res);
  }

  async removeLocal(uid: string): Promise<void> {
    const res = await fetch(`/api/db/events/${encodeURIComponent(uid)}`, { method: 'DELETE', signal: within(REQUEST_TIMEOUT_MS) });
    if (!res.ok) throw await refusal(res);
  }

  async removeHa(body: DeleteBody): Promise<void> {
    const res = await haFetch('/api/ha/calendar/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: within(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) throw await refusal(res);
  }
}
