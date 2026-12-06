import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake } from '@test/core/di/container.fake';
import { FakeHaStatesRepository } from '@test/features/devices/data/ha-states.http.repository.fake';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import type { ICalendarClient } from '@/features/calendar/domain/calendar.http.repository.interface';
import type { ICalendarPreferencesRepository } from '@/features/calendar/domain/calendar-preferences.repository.interface';
import { CALENDAR_TYPES } from '@/features/calendar/domain/calendar.types';
import { LOCAL_CALENDAR } from '@/features/calendar/domain/calendar.utils';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IHaStatesRepository } from '@/features/devices/domain/ha-states.repository.interface';
import { FakeCalendarClient } from '@test/features/calendar/domain/calendar.http.repository.fake';
import { FakeCalendarPreferencesRepository } from '@test/features/calendar/domain/calendar-preferences.repository.fake';
import {
  makeCalEvent,
  makeEventInput,
  makeHaEvent,
} from '@test/features/calendar/domain/calendar.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const SAY = 'Could not reach the calendar. Try again in a moment.';

async function load() {
  vi.resetModules(); // a fresh store per test
  const client = bindFake<ICalendarClient>(
    CALENDAR_TYPES.Client,
    new FakeCalendarClient(),
  ) as FakeCalendarClient;
  const prefs = bindFake<ICalendarPreferencesRepository>(
    CALENDAR_TYPES.Preferences,
    new FakeCalendarPreferencesRepository(),
  ) as FakeCalendarPreferencesRepository;
  const states = bindFake<IHaStatesRepository>(
    DEVICES_TYPES.StatesRepository,
    new FakeHaStatesRepository(),
  ) as FakeHaStatesRepository;
  const homes = await import('@/core/services/home-assistant/ha-home.utils');
  const scope = new FakeHomeScope(null);
  homes.bindHomeScope(scope);
  const mod = await import('@/features/calendar/application/calendar.store');
  const { CalendarRefusal } = await import('@/features/calendar/domain/calendar.errors'); // the copy the reloaded store knows
  return { client, prefs, states, scope, homes, CalendarRefusal, ...mod };
}

describe('calendar store', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 10, 21, 10, 0) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads the Home Assistant calendars and the dashboard calendar together, merged by start', async () => {
    const { client, useCalendar } = await load();
    client.calendarList = { calendars: [{ entity_id: 'calendar.family', name: 'Family' }] };
    client.haData = {
      'calendar.family': [
        makeHaEvent({
          summary: 'Late',
          start: { dateTime: '2026-11-21T18:00:00+00:00' },
          end: { dateTime: '2026-11-21T19:00:00+00:00' },
        }),
      ],
    };
    await client.addLocal(
      makeEventInput({
        title: 'Early',
        start: '2026-11-21T08:00:00+00:00',
        end: '2026-11-21T09:00:00+00:00',
      }),
    );
    await useCalendar.getState().refresh();
    const s = useCalendar.getState();
    expect(s.events.map((e) => [e.calendar, e.title])).toEqual([
      [LOCAL_CALENDAR, 'Early'],
      ['calendar.family', 'Late'],
    ]);
    expect(s).toMatchObject({
      loaded: true,
      loading: false,
      haKnown: true,
      failed: [],
      localFailed: false,
    });
    expect(s.calendars).toEqual([{ entity_id: 'calendar.family', name: 'Family' }]);
  });

  it('shows loading while it reads', async () => {
    const { client, useCalendar } = await load();
    const release = client.holdNext('calendars');
    const pending = useCalendar.getState().refresh();
    expect(useCalendar.getState().loading).toBe(true);
    release();
    await pending;
    expect(useCalendar.getState().loading).toBe(false);
  });

  it('keeps going when Home Assistant cannot be asked: the dashboard calendar still shows and haKnown is false', async () => {
    const { client, useCalendar } = await load();
    client.failNext('calendars');
    await client.addLocal(
      makeEventInput({ start: '2026-11-21T08:00:00+00:00', end: '2026-11-21T09:00:00+00:00' }),
    );
    await useCalendar.getState().refresh();
    expect(useCalendar.getState()).toMatchObject({ haKnown: false, localFailed: false });
    expect(useCalendar.getState().events).toHaveLength(1);
  });

  it('reports the HA calendars that failed and a dashboard calendar that could not be read', async () => {
    const { client, useCalendar } = await load();
    client.calendarList = {
      calendars: [
        { entity_id: 'calendar.a', name: 'A' },
        { entity_id: 'calendar.b', name: 'B' },
      ],
    };
    client.failedEntities = ['calendar.b'];
    client.failNext('localEvents');
    await useCalendar.getState().refresh();
    expect(useCalendar.getState()).toMatchObject({ failed: ['calendar.b'], localFailed: true });
  });

  it('marks every wanted calendar failed when the events request itself fails', async () => {
    const { client, useCalendar } = await load();
    client.calendarList = { calendars: [{ entity_id: 'calendar.a', name: 'A' }] };
    client.failNext('haEvents');
    await useCalendar.getState().refresh();
    expect(useCalendar.getState().failed).toEqual(['calendar.a']);
  });

  it('does not ask for hidden calendars, nor the dashboard calendar when it is hidden', async () => {
    const { client, prefs, useCalendar } = await load();
    client.calendarList = {
      calendars: [
        { entity_id: 'calendar.a', name: 'A' },
        { entity_id: 'calendar.b', name: 'B' },
      ],
    };
    prefs.hidden = ['calendar.a', LOCAL_CALENDAR];
    useCalendar.getState().setOpen(true); // opening reads what the device remembers
    await useCalendar.getState().refresh();
    expect(client.callsTo('haEvents')[0].args[0]).toEqual(['calendar.b']);
    expect(client.callsTo('localEvents')).toHaveLength(0);
  });

  it('opening reads the remembered view and hidden calendars; the view and the hidden list are remembered when changed', async () => {
    const { client, prefs, useCalendar } = await load();
    prefs.view = 'agenda';
    prefs.hidden = ['calendar.x'];
    useCalendar.getState().setOpen(true);
    expect(useCalendar.getState()).toMatchObject({
      open: true,
      view: 'agenda',
      hidden: ['calendar.x'],
    });
    useCalendar.getState().setView('week');
    expect(prefs.view).toBe('week');
    useCalendar.getState().toggleCalendar('calendar.y');
    expect(prefs.hidden).toEqual(['calendar.x', 'calendar.y']);
    useCalendar.getState().toggleCalendar('calendar.x');
    expect(prefs.hidden).toEqual(['calendar.y']);
    await vi.waitFor(() => expect(client.callsTo('calendars').length).toBeGreaterThan(0));
  });

  it('remembers the card setting, and keeps it when the device cannot say', async () => {
    const { prefs, useCalendar } = await load();
    useCalendar.getState().setCard(false);
    expect([useCalendar.getState().card, prefs.card]).toEqual([false, false]);
    prefs.card = true;
    useCalendar.getState().hydrateCard();
    expect(useCalendar.getState().card).toBe(true);
    prefs.card = null;
    useCalendar.getState().setCard(false);
    prefs.card = null;
    useCalendar.getState().hydrateCard();
    expect(useCalendar.getState().card).toBe(false);
  });

  it('moves to another month only when the picked day leaves the shown one', async () => {
    const { client, useCalendar } = await load();
    const asked = () => client.callsTo('calendars').length;
    useCalendar.getState().setDay(new Date(2026, 10, 25));
    expect(asked()).toBe(0);
    useCalendar.getState().setDay(new Date(2026, 11, 3));
    expect(new Date(useCalendar.getState().anchor).getMonth()).toBe(11);
    await vi.waitFor(() => expect(asked()).toBe(1));
  });

  describe('add', () => {
    it('stores a dashboard event through the client, then reloads', async () => {
      const { client, useCalendar } = await load();
      expect(await useCalendar.getState().add(LOCAL_CALENDAR, makeEventInput())).toBeNull();
      expect(client.callsTo('addLocal')).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(0);
      await vi.waitFor(() => expect(client.callsTo('localEvents').length).toBeGreaterThan(0));
    });

    it('creates an HA event as a calendar service call and reloads after a moment', async () => {
      const { client, states, useCalendar } = await load();
      const input = makeEventInput({ description: 'notes' });
      expect(await useCalendar.getState().add('calendar.family', input)).toBeNull();
      expect(states.callsTo('callService')[0].args[0]).toEqual({
        domain: 'calendar',
        service: 'create_event',
        entity_id: 'calendar.family',
        data: {
          summary: 'Dentist',
          start_date_time: input.start,
          end_date_time: input.end,
          description: 'notes',
        },
      });
      expect(client.callsTo('calendars')).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(700);
      await vi.waitFor(() => expect(client.callsTo('calendars').length).toBeGreaterThan(0));
    });

    it('answers the sentence of a refusal, and a plain one for any other failure', async () => {
      const { client, states, useCalendar, CalendarRefusal } = await load();
      client.failNext('addLocal', new CalendarRefusal('Give the event a name.'));
      expect(await useCalendar.getState().add(LOCAL_CALENDAR, makeEventInput())).toBe(
        'Give the event a name.',
      );
      client.failNext('addLocal', new Error(''));
      expect(await useCalendar.getState().add(LOCAL_CALENDAR, makeEventInput())).toBe(SAY);
      states.failNext('callService', new Error('HA says no'));
      expect(await useCalendar.getState().add('calendar.family', makeEventInput())).toBe(SAY); // a runtime message never reaches the screen
      states.failNext('callService', new Error('fetch failed'));
      expect(await useCalendar.getState().add('calendar.family', makeEventInput())).toBe(
        'Doshy cannot reach Home Assistant.',
      );
    });

    it('shows a hidden calendar again when an event is added to it', async () => {
      const { prefs, useCalendar } = await load();
      prefs.hidden = ['calendar.family'];
      useCalendar.getState().setOpen(true);
      await useCalendar.getState().add('calendar.family', makeEventInput());
      expect(useCalendar.getState().hidden).toEqual([]);
    });
  });

  describe('remove', () => {
    it('deletes a dashboard event by its uid and reloads', async () => {
      const { client, useCalendar } = await load();
      await client.addLocal(makeEventInput());
      const uid = client.local[0].uid;
      expect(
        await useCalendar
          .getState()
          .remove(makeCalEvent({ calendar: LOCAL_CALENDAR, uid }), 'this'),
      ).toBeNull();
      expect(client.callsTo('removeLocal')[0].args).toEqual([uid]);
      expect(client.local).toEqual([]);
      expect(client.callsTo('localEvents').length).toBeGreaterThan(0);
    });

    it('deletes an HA event with the scope the person chose', async () => {
      const { client, useCalendar } = await load();
      const ev = makeCalEvent({ uid: 'u2', recurrenceId: '20261121', rrule: 'FREQ=DAILY' });
      expect(await useCalendar.getState().remove(ev, 'future')).toBeNull();
      expect(client.callsTo('removeHa')[0].args).toEqual([
        {
          entity_id: 'calendar.family',
          uid: 'u2',
          recurrence_id: '20261121',
          recurrence_range: 'THIS_AND_FUTURE',
        },
      ]);
    });

    it('refuses what cannot be deleted without calling the server', async () => {
      const { client, useCalendar } = await load();
      expect(
        await useCalendar.getState().remove(makeCalEvent({ calendar: LOCAL_CALENDAR }), 'this'),
      ).toBe(SAY);
      expect(
        await useCalendar.getState().remove(makeCalEvent({ calendar: 'calendar.family' }), 'this'),
      ).toBe('That event cannot be deleted from here.');
      expect(client.callsTo('removeLocal')).toHaveLength(0);
      expect(client.callsTo('removeHa')).toHaveLength(0);
    });

    it('answers the sentence of a refusal and the generic one for any other failure, without reloading', async () => {
      const { client, useCalendar, CalendarRefusal } = await load();
      const ev = makeCalEvent({ uid: 'u1' });
      client.failNext(
        'removeHa',
        new CalendarRefusal('Home Assistant could not delete that event.'),
      );
      expect(await useCalendar.getState().remove(ev, 'all')).toBe(
        'Home Assistant could not delete that event.',
      );
      client.failNext('removeHa', new TypeError('offline'));
      expect(await useCalendar.getState().remove(ev, 'all')).toBe(SAY);
      expect(client.callsTo('calendars')).toHaveLength(0);
    });
  });

  it("forgets the old home's calendars when another home comes on screen and reads the new one", async () => {
    const { client, scope, useCalendar } = await load();
    client.calendarList = { calendars: [{ entity_id: 'calendar.a', name: 'A' }] };
    await useCalendar.getState().refresh();
    expect(useCalendar.getState().loaded).toBe(true);
    client.calendarList = { calendars: [{ entity_id: 'calendar.cabin', name: 'Cabin' }] };
    scope.switchTo('cabin');
    expect(useCalendar.getState()).toMatchObject({ calendars: [], events: [], loaded: false });
    await vi.waitFor(() =>
      expect(useCalendar.getState().calendars).toEqual([
        { entity_id: 'calendar.cabin', name: 'Cabin' },
      ]),
    );
  });
});
