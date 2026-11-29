import type { CalEvent } from '@/features/calendar/domain/calendar.utils';
import type { EventInput } from '@/features/calendar/domain/calendar-input.utils';

let seq = 0;

/** A calendar event as the panel holds it (a timed HA event on `calendar.family` unless overridden). */
export const makeCalEvent = (over: Partial<CalEvent> = {}): CalEvent => ({
  id: `e${seq++}`,
  calendar: 'calendar.family',
  title: 'Event',
  description: '',
  location: '',
  allDay: false,
  start: Date.parse('2026-11-21T10:00:00Z'),
  end: Date.parse('2026-11-21T11:00:00Z'),
  ...over,
});

/** A checked event input, timed by default. */
export const makeEventInput = (over: Partial<EventInput> = {}): EventInput => ({
  title: 'Dentist',
  allDay: false,
  start: '2026-11-21T14:00:00+02:00',
  end: '2026-11-21T15:00:00+02:00',
  description: '',
  location: '',
  ...over,
});

/** One event the way Home Assistant's calendar API answers it. */
export const makeHaEvent = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  summary: 'Standup',
  uid: `u${seq++}`,
  start: { dateTime: '2026-11-21T10:00:00+00:00' },
  end: { dateTime: '2026-11-21T10:30:00+00:00' },
  ...over,
});
