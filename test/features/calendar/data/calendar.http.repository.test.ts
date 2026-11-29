import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { CalendarHttpRepository } from '@/features/calendar/data/calendar.http.repository';
import { CalendarRefusal } from '@/features/calendar/domain/calendar.errors';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { makeEventInput } from '@test/features/calendar/domain/calendar.fixture';

const RANGE = { start: '2026-11-01T00:00:00.000Z', end: '2026-12-01T00:00:00.000Z' };
const QS = `start=${encodeURIComponent(RANGE.start)}&end=${encodeURIComponent(RANGE.end)}`;

describe('CalendarHttpRepository', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    bindHomeScope(new FakeHomeScope('cabin'));
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => bindHomeScope(null));

  const url = (call = 0) => String(fetchMock.mock.calls[call][0]);
  const init = (call = 0) => fetchMock.mock.calls[call][1] as RequestInit;

  it('reads the calendar list from the HA route, with the home header', async () => {
    fetchMock.mockResolvedValue(Response.json({ calendars: [{ entity_id: 'calendar.a', name: 'A' }], error: true }));
    expect(await new CalendarHttpRepository().calendars()).toEqual({ calendars: [{ entity_id: 'calendar.a', name: 'A' }], error: true });
    expect(url()).toBe('/api/ha/calendar/list');
    expect(new Headers(init().headers).get('x-doshy-home')).toBe('cabin');
  });

  it('rejects when a read answers an error status', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 502 }));
    await expect(new CalendarHttpRepository().calendars()).rejects.toThrow('HTTP 502');
  });

  it('asks the events of several calendars with the range, and fresh only when wanted', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(Response.json({ calendars: {}, failed: [] })));
    const repo = new CalendarHttpRepository();
    await repo.haEvents(['calendar.a', 'calendar.b'], RANGE, false);
    await repo.haEvents(['calendar.a'], RANGE, true);
    expect(url(0)).toBe(`/api/ha/calendar/events?entity=calendar.a&entity=calendar.b&${QS}`);
    expect(url(1)).toBe(`/api/ha/calendar/events?entity=calendar.a&${QS}&fresh=1`);
  });

  it('reads the dashboard calendar without the home header', async () => {
    fetchMock.mockResolvedValue(Response.json({ events: [{ uid: 'x' }] }));
    expect(await new CalendarHttpRepository().localEvents(RANGE)).toEqual([{ uid: 'x' }]);
    expect(url()).toBe(`/api/db/events?${QS}`);
    expect(init().headers).toBeUndefined();
  });

  it('posts a new event as JSON', async () => {
    fetchMock.mockResolvedValue(Response.json({ event: {} }, { status: 201 }));
    const input = makeEventInput();
    await new CalendarHttpRepository().addLocal(input);
    expect(url()).toBe('/api/db/events');
    expect(init()).toMatchObject({ method: 'POST', body: JSON.stringify(input) });
  });

  it('refuses with the sentence of the server, or the generic one when it has none', async () => {
    const repo = new CalendarHttpRepository();
    fetchMock.mockResolvedValueOnce(Response.json({ error: 'Give the event a name.' }, { status: 400 }));
    await expect(repo.addLocal(makeEventInput())).rejects.toThrow(new CalendarRefusal('Give the event a name.'));
    fetchMock.mockResolvedValueOnce(new Response('oops', { status: 500 }));
    await expect(repo.removeLocal('u1')).rejects.toThrow('Could not reach the calendar. Try again in a moment.');
    fetchMock.mockResolvedValueOnce(Response.json({ error: '' }, { status: 500 }));
    await expect(repo.removeLocal('u1')).rejects.toBeInstanceOf(CalendarRefusal);
  });

  it('deletes a dashboard event by its escaped id', async () => {
    fetchMock.mockResolvedValue(Response.json({ ok: true }));
    await new CalendarHttpRepository().removeLocal('a/b');
    expect(url()).toBe('/api/db/events/a%2Fb');
    expect(init().method).toBe('DELETE');
  });

  it('deletes an HA event through the HA route with the home header', async () => {
    fetchMock.mockResolvedValue(Response.json({ ok: true }));
    await new CalendarHttpRepository().removeHa({ entity_id: 'calendar.a', uid: 'u1' });
    expect(url()).toBe('/api/ha/calendar/delete');
    expect(init()).toMatchObject({ method: 'POST', body: JSON.stringify({ entity_id: 'calendar.a', uid: 'u1' }) });
    expect(new Headers(init().headers).get('x-doshy-home')).toBe('cabin');
  });

  it('lets a network failure through as it is', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'));
    await expect(new CalendarHttpRepository().removeLocal('u1')).rejects.toThrow('offline');
  });
});
