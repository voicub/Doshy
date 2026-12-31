import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import {
  expectInitDestroyCycle,
  expectLateAnswerIgnored,
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';
import { FakeHaStatesRepository } from '@test/features/devices/data/ha-states.http.repository.fake';
import { FakeCalendarClient } from '@test/features/calendar/domain/calendar.http.repository.fake';
import { FakeCalendarPreferencesRepository } from '@test/features/calendar/domain/calendar-preferences.repository.fake';
import { makeEventInput } from '@test/features/calendar/domain/calendar.fixture';
import type { ICalendarClient } from '@/features/calendar/domain/calendar.http.repository.interface';
import type { ICalendarPreferencesRepository } from '@/features/calendar/domain/calendar-preferences.repository.interface';
import { CALENDAR_TYPES } from '@/features/calendar/domain/calendar.types';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IHaStatesRepository } from '@/features/devices/domain/ha-states.repository.interface';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

let fakes: BrowserFakes;

// Dynamic imports: the store resolves its client at import time, so each test loads a fresh copy after vi.resetModules().
async function load() {
  vi.resetModules();
  const client = bindFake<ICalendarClient>(
    CALENDAR_TYPES.Client,
    new FakeCalendarClient(),
  ) as FakeCalendarClient;
  bindFake<ICalendarPreferencesRepository>(
    CALENDAR_TYPES.Preferences,
    new FakeCalendarPreferencesRepository(),
  );
  bindFake<IHaStatesRepository>(DEVICES_TYPES.StatesRepository, new FakeHaStatesRepository());
  (await import('@/core/services/home-assistant/ha-home.utils')).bindHomeScope(
    new FakeHomeScope(null),
  );
  await client.addLocal(
    makeEventInput({
      title: 'Dentist',
      start: '2026-11-21T08:00:00+00:00',
      end: '2026-11-21T09:00:00+00:00',
    }),
  );
  const { useCalendar } = await import('@/features/calendar/application/calendar.store');
  return { client, useCalendar };
}

beforeEach(() => {
  fakes = installBrowserFakes();
  vi.setSystemTime(new Date(2026, 10, 21, 10, 0));
});
afterEach(() => {
  fakes.restore();
  resetFakes();
});

describe('calendar store lifecycle', () => {
  it('release drops the shown events, a second refresh works, overlapped refreshes keep one set', async () => {
    const { useCalendar } = await load();
    await useCalendar.getState().refresh();
    expect(useCalendar.getState().events.length).toBeGreaterThan(0); // the cycle below is not vacuous
    useCalendar.getState().release();
    await expectInitDestroyCycle({
      fakes,
      opens: false,
      init: () => useCalendar.getState().refresh(),
      destroy: () => useCalendar.getState().release(),
      large: () => useCalendar.getState().events.length,
    });
  });

  it('a read that finishes after release writes nothing', async () => {
    const { client, useCalendar } = await load();
    let release = () => {};
    await expectLateAnswerIgnored({
      fakes,
      init: () => {
        release = client.holdNext('calendars');
        return useCalendar.getState().refresh();
      },
      destroy: () => useCalendar.getState().release(),
      answer: () => release(),
      large: () => useCalendar.getState().events.length + (useCalendar.getState().loaded ? 1 : 0),
    });
  });
});
