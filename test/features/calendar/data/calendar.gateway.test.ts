import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { wsCommand } from '@/core/services/home-assistant/ha-ws-command.utils';
import { CalendarGateway, pick } from '@/features/calendar/data/calendar.gateway';
import { FakeHomeAssistantService, MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { makeHaEvent } from '@test/features/calendar/domain/calendar.fixture';

vi.mock('@/core/services/home-assistant/ha-ws-command.utils', () => ({ wsCommand: vi.fn(async () => ({})) }));

const START = '2026-11-01T00:00:00.000Z';
const END = '2026-12-01T00:00:00.000Z';
const CABIN = { ...MAIN_HA_HOME, id: 'cabin' };
const entry = (entity_id: string, name?: unknown) => ({ entity_id, name });

type Answers = { calendars?: () => Response; events?: Record<string, () => Response> };

/** A Home Assistant that answers `calendars` and `calendars/<entity>?...` from the script and records every path asked. */
function setup(answers: Answers = {}) {
  const ha = new FakeHomeAssistantService();
  const paths: string[] = [];
  ha.fetch = async (path) => {
    paths.push(path);
    if (path === 'calendars') return (answers.calendars ?? (() => Response.json([])))();
    const entity = path.slice('calendars/'.length).split('?')[0];
    return (answers.events?.[entity] ?? (() => Response.json([])))();
  };
  return { ha, paths, gateway: new CalendarGateway(ha) };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.useRealTimers());

describe('CalendarGateway.calendars', () => {
  it('is empty when the calendar integration is not installed (404)', async () => {
    const { gateway } = setup({ calendars: () => new Response('', { status: 404 }) });
    expect(await gateway.calendars(MAIN_HA_HOME)).toEqual([]);
  });

  it('throws a plain error for any other failure', async () => {
    const { gateway } = setup({ calendars: () => new Response('', { status: 500 }) });
    await expect(gateway.calendars(MAIN_HA_HOME)).rejects.toThrow('Home Assistant HTTP 500');
  });

  it('keeps calendar entities only, trims and caps names at 100, and falls back to the entity id', async () => {
    const { gateway } = setup({
      calendars: () => Response.json([entry('calendar.a', '  Family  '), entry('calendar.b', 'x'.repeat(150)), entry('calendar.c', '   '), entry('calendar.d', 5), entry('light.kitchen', 'Lamp'), null, entry('calendar.BAD', 'x')]),
    });
    expect(await gateway.calendars(MAIN_HA_HOME)).toEqual([
      { entity_id: 'calendar.a', name: 'Family' },
      { entity_id: 'calendar.b', name: 'x'.repeat(100) },
      { entity_id: 'calendar.c', name: 'calendar.c' },
      { entity_id: 'calendar.d', name: 'calendar.d' },
    ]);
  });

  it('lists at most 50 calendars', async () => {
    const { gateway } = setup({ calendars: () => Response.json(Array.from({ length: 80 }, (_, i) => entry(`calendar.c${i}`, 'n'))) });
    expect(await gateway.calendars(MAIN_HA_HOME)).toHaveLength(50);
  });

  it('reuses the answer for 20 seconds per home and asks again after', async () => {
    const { gateway, paths } = setup();
    await gateway.calendars(MAIN_HA_HOME);
    await gateway.calendars(MAIN_HA_HOME);
    expect(paths).toHaveLength(1);
    await gateway.calendars(CABIN);
    expect(paths).toHaveLength(2);
    vi.advanceTimersByTime(20_001);
    await gateway.calendars(MAIN_HA_HOME);
    expect(paths).toHaveLength(3);
  });

  it('does not keep a failed answer', async () => {
    let status = 500;
    const { gateway } = setup({ calendars: () => (status === 200 ? Response.json([entry('calendar.a', 'A')]) : new Response('', { status })) });
    await expect(gateway.calendars(MAIN_HA_HOME)).rejects.toThrow();
    status = 200;
    expect(await gateway.calendars(MAIN_HA_HOME)).toHaveLength(1);
  });
});

describe('pick', () => {
  it('keeps the text fields and date objects only', () => {
    const raw = { summary: 'S', description: 'D', location: 'L', uid: 'u', recurrence_id: 'r', rrule: 'FREQ=DAILY', secret: 'x', organizer: { email: 'a@b.c' }, start: { dateTime: 't', timeZone: 'z' }, end: { date: '2026-11-22', extra: 1 } };
    expect(pick(raw)).toEqual({ summary: 'S', description: 'D', location: 'L', uid: 'u', recurrence_id: 'r', rrule: 'FREQ=DAILY', start: { dateTime: 't' }, end: { date: '2026-11-22' } });
  });

  it('accepts a plain string start and drops what has no readable start', () => {
    expect(pick({ start: '2026-11-21', summary: 5 })).toEqual({ start: '2026-11-21' });
    expect(pick({ summary: 'no start' })).toBeNull();
    expect(pick({ start: { nothing: 1 } })).toBeNull();
    expect(pick('text')).toBeNull();
    expect(pick(null)).toBeNull();
  });
});

describe('CalendarGateway.events', () => {
  it('reads each calendar over the range and answers only the whitelisted fields', async () => {
    const { gateway, paths } = setup({ events: { 'calendar.a': () => Response.json([{ ...makeHaEvent({ uid: 'u1' }), token: 'leak' }]) } });
    const out = await gateway.events(MAIN_HA_HOME, ['calendar.a'], START, END, false);
    expect(out).toEqual({ calendars: { 'calendar.a': [makeHaEvent({ uid: 'u1' })] }, failed: [] });
    expect(paths).toEqual([`calendars/calendar.a?start=${encodeURIComponent(START)}&end=${encodeURIComponent(END)}`]);
  });

  it('keeps at most 500 events per calendar and skips rows without a start', async () => {
    const rows = [...Array.from({ length: 600 }, (_, i) => makeHaEvent({ uid: `u${i}` })), { summary: 'no start' }];
    const { gateway } = setup({ events: { 'calendar.a': () => Response.json(rows) } });
    const out = await gateway.events(MAIN_HA_HOME, ['calendar.a'], START, END, false);
    expect(out.calendars['calendar.a']).toHaveLength(500);
  });

  it('reports a calendar that fails and still answers the others', async () => {
    const { gateway } = setup({ events: { 'calendar.a': () => Response.json([makeHaEvent()]), 'calendar.b': () => new Response('', { status: 500 }) } });
    const out = await gateway.events(MAIN_HA_HOME, ['calendar.a', 'calendar.b'], START, END, false);
    expect(Object.keys(out.calendars)).toEqual(['calendar.a']);
    expect(out.failed).toEqual(['calendar.b']);
  });

  it('logs one line when several calendars fail the same way', async () => {
    const down = () => new Response('', { status: 504 });
    const { gateway } = setup({ events: { 'calendar.a': down, 'calendar.b': down, 'calendar.c': down } });
    const out = await gateway.events(MAIN_HA_HOME, ['calendar.a', 'calendar.b', 'calendar.c'], START, END, false);
    expect(out.failed).toEqual(['calendar.a', 'calendar.b', 'calendar.c']);
    expect(vi.mocked(console.error).mock.calls).toEqual([['calendar events: Home Assistant HTTP 504']]);
  });

  it('reuses an answer for 20 seconds per home, calendar and range, and retries a failed one at once', async () => {
    let bStatus = 500;
    const { gateway, paths } = setup({ events: { 'calendar.a': () => Response.json([]), 'calendar.b': () => (bStatus === 200 ? Response.json([]) : new Response('', { status: bStatus })) } });
    await gateway.events(MAIN_HA_HOME, ['calendar.a', 'calendar.b'], START, END, false);
    bStatus = 200;
    await gateway.events(MAIN_HA_HOME, ['calendar.a', 'calendar.b'], START, END, false);
    expect(paths.filter((p) => p.startsWith('calendars/calendar.a'))).toHaveLength(1);
    expect(paths.filter((p) => p.startsWith('calendars/calendar.b'))).toHaveLength(2);
    await gateway.events(CABIN, ['calendar.a'], START, END, false);
    expect(paths.filter((p) => p.startsWith('calendars/calendar.a'))).toHaveLength(2);
    vi.advanceTimersByTime(20_001);
    await gateway.events(MAIN_HA_HOME, ['calendar.a'], START, END, false);
    expect(paths.filter((p) => p.startsWith('calendars/calendar.a'))).toHaveLength(3);
  });

  it('skips the cache when fresh is asked', async () => {
    const { gateway, paths } = setup();
    await gateway.events(MAIN_HA_HOME, ['calendar.a'], START, END, false);
    await gateway.events(MAIN_HA_HOME, ['calendar.a'], START, END, true);
    expect(paths).toHaveLength(2);
  });
});

describe('CalendarGateway.remove', () => {
  it('sends the delete command over the WebSocket of the home', async () => {
    const { gateway } = setup();
    const command = { type: 'calendar/event/delete', entity_id: 'calendar.family', uid: 'u1' } as const;
    await gateway.remove(MAIN_HA_HOME, command);
    expect(vi.mocked(wsCommand).mock.calls[0]).toMatchObject([MAIN_HA_HOME.baseUrl, MAIN_HA_HOME.token, expect.anything(), command, 'Home Assistant could not delete the event']);
  });

  it('rejects when Home Assistant refuses', async () => {
    const { gateway } = setup();
    vi.mocked(wsCommand).mockRejectedValueOnce(new Error('Home Assistant could not delete the event'));
    await expect(gateway.remove(MAIN_HA_HOME, { type: 'calendar/event/delete', entity_id: 'calendar.family', uid: 'u' })).rejects.toThrow('could not delete');
  });
});
