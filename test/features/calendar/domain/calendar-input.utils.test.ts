import { test } from 'vitest';
import assert from 'node:assert/strict';

process.env.TZ = 'Europe/Bucharest'; // the offsets below are Bucharest's (EET +02:00, EEST +03:00); set before any Date is built
import {
  checkEventInput,
  createEventData,
  defaultForm,
  deleteBody,
  formToInput,
  validateDelete,
  type EventForm,
} from '@/features/calendar/domain/calendar-input.utils';
import type { CalEvent } from '@/features/calendar/domain/calendar.utils';

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
let seq = 0;
const ev = (over: Partial<CalEvent>): CalEvent => ({
  id: `e${seq++}`,
  calendar: 'calendar.family',
  title: 'T',
  description: '',
  location: '',
  allDay: false,
  start: 0,
  end: 0,
  ...over,
});

test('invalid events are refused and valid ones are trimmed', () => {
  const ok = {
    title: '  Dentist ',
    allDay: false,
    start: '2026-11-21T14:00:00+02:00',
    end: '2026-11-21T15:00:00+02:00',
    description: ' notes\nline 2 ',
    location: '',
  };
  const r = checkEventInput(ok);
  assert.ok(r.ok);
  assert.equal(r.ok && r.value.title, 'Dentist');
  assert.equal(r.ok && r.value.description, 'notes\nline 2');
  const refused = (over: Record<string, unknown>) => !checkEventInput({ ...ok, ...over }).ok;
  for (const over of [
    { title: '   ' },
    { title: 'x'.repeat(201) },
    { title: 'a\nb' },
    { location: 'x'.repeat(201) },
    { description: 'x'.repeat(2001) },
    { end: '2026-11-21T13:00:00+02:00' },
    { end: ok.start },
    { end: '2026-11-21T15:00:00' },
    { allDay: 'yes' },
    { start: '1999-01-01T00:00:00Z', end: '1999-01-01T01:00:00Z' },
    { allDay: true, start: '2026-11-21', end: '2026-11-21' },
    { allDay: true, start: '2026-02-30', end: '2026-03-01' },
  ])
    assert.ok(refused(over), JSON.stringify(over));
  assert.equal(checkEventInput(null).ok, false);
  assert.equal(
    checkEventInput({ ...ok, allDay: true, start: '2026-11-21', end: '2026-11-22' }).ok,
    true,
  );
});

const form = (over: Partial<EventForm> = {}): EventForm => ({
  title: 'Dentist',
  allDay: false,
  startDate: '2026-11-21',
  startTime: '14:00',
  endDate: '2026-11-21',
  endTime: '15:00',
  description: '',
  location: '',
  ...over,
});

test('the form becomes an event: timed events carry the local offset, all-day end is the day after the last day', () => {
  const t = formToInput(form());
  assert.ok(t.ok);
  assert.deepEqual(t.ok && [t.value.start, t.value.end], [
    '2026-11-21T14:00:00+02:00',
    '2026-11-21T15:00:00+02:00',
  ]);
  const summer = formToInput(form({ startDate: '2026-07-01', endDate: '2026-07-01' }));
  assert.equal(
    summer.ok && summer.value.start,
    '2026-07-01T14:00:00+03:00',
    'the offset follows DST',
  );
  const a = formToInput(form({ allDay: true, endDate: '2026-11-23' }));
  assert.deepEqual(a.ok && [a.value.start, a.value.end], ['2026-11-21', '2026-11-24']);
  const one = formToInput(form({ allDay: true }));
  assert.deepEqual(one.ok && [one.value.start, one.value.end], ['2026-11-21', '2026-11-22']);
});

test('form mistakes are refused', () => {
  for (const f of [
    form({ title: '' }),
    form({ endTime: '13:00' }),
    form({ endTime: '14:00' }),
    form({ startTime: '' }),
    form({ startTime: '25:00' }),
    form({ startDate: '' }),
    form({ allDay: true, endDate: '2026-11-20' }),
    form({ allDay: true, startDate: '' }),
  ])
    assert.equal(formToInput(f).ok, false, JSON.stringify(f));
});

test('a new form starts at the next full hour today, else 09:00, and lasts an hour (also over midnight)', () => {
  const today = defaultForm(d(2026, 11, 21), new Date(2026, 10, 21, 10, 20));
  assert.deepEqual(
    [today.startDate, today.startTime, today.endDate, today.endTime],
    ['2026-11-21', '11:00', '2026-11-21', '12:00'],
  );
  const late = defaultForm(d(2026, 11, 21), new Date(2026, 10, 21, 23, 40));
  assert.deepEqual(
    [late.startDate, late.startTime, late.endDate, late.endTime],
    ['2026-11-22', '00:00', '2026-11-22', '01:00'],
  );
  const other = defaultForm(d(2026, 12, 3), new Date(2026, 10, 21, 10, 20));
  assert.deepEqual(
    [other.startDate, other.startTime, other.endTime],
    ['2026-12-03', '09:00', '10:00'],
  );
});

test("create_event service data uses HA's field names and leaves out empty extras", () => {
  const timed = formToInput(form({ description: 'Bring card', location: 'Main St' }));
  assert.ok(timed.ok);
  assert.deepEqual(createEventData(timed.value), {
    summary: 'Dentist',
    start_date_time: '2026-11-21T14:00:00+02:00',
    end_date_time: '2026-11-21T15:00:00+02:00',
    description: 'Bring card',
    location: 'Main St',
  });
  const day = formToInput(form({ allDay: true }));
  assert.ok(day.ok);
  assert.deepEqual(createEventData(day.value), {
    summary: 'Dentist',
    start_date: '2026-11-21',
    end_date: '2026-11-22',
  });
});

test('delete: one-off, this occurrence, this and later, the whole series', () => {
  const one = ev({ uid: 'u1', calendar: 'calendar.family' });
  assert.deepEqual(deleteBody(one, 'this'), { entity_id: 'calendar.family', uid: 'u1' });
  const rec = ev({
    uid: 'u2',
    calendar: 'calendar.family',
    recurrenceId: '20261121',
    rrule: 'FREQ=DAILY',
  });
  assert.deepEqual(deleteBody(rec, 'this'), {
    entity_id: 'calendar.family',
    uid: 'u2',
    recurrence_id: '20261121',
  });
  assert.deepEqual(deleteBody(rec, 'future'), {
    entity_id: 'calendar.family',
    uid: 'u2',
    recurrence_id: '20261121',
    recurrence_range: 'THIS_AND_FUTURE',
  });
  assert.deepEqual(deleteBody(rec, 'all'), { entity_id: 'calendar.family', uid: 'u2' });
  assert.equal(
    deleteBody(ev({ calendar: 'calendar.family' }), 'this'),
    null,
    'no uid, nothing to delete',
  );
  assert.equal(
    deleteBody(ev({ uid: 'u', calendar: 'local' }), 'this'),
    null,
    'the dashboard calendar is not deleted through HA',
  );
});

test('the delete request is checked strictly before anything reaches Home Assistant', () => {
  const good = { entity_id: 'calendar.family', uid: 'abc@google.com' };
  assert.deepEqual(validateDelete(good), {
    ok: true,
    value: { type: 'calendar/event/delete', ...good },
  });
  assert.deepEqual(
    validateDelete({
      ...good,
      recurrence_id: '20261121T100000Z',
      recurrence_range: 'THIS_AND_FUTURE',
    }),
    {
      ok: true,
      value: {
        type: 'calendar/event/delete',
        ...good,
        recurrence_id: '20261121T100000Z',
        recurrence_range: 'THIS_AND_FUTURE',
      },
    },
  );
  const bad: unknown[] = [
    null,
    'x',
    {},
    { uid: 'u' },
    { ...good, entity_id: 'light.kitchen' },
    { ...good, entity_id: 'calendar.' },
    { ...good, entity_id: 'calendar.a b' },
    { ...good, entity_id: 'calendar.A' },
    { ...good, uid: '' },
    { ...good, uid: 'x'.repeat(256) },
    { ...good, uid: 'a\nb' },
    { ...good, uid: 5 },
    { ...good, recurrence_id: '' },
    { ...good, recurrence_id: 5 },
    { ...good, recurrence_id: 'x'.repeat(101) },
    { ...good, recurrence_range: 'THIS_AND_FUTURE' },
    { ...good, recurrence_id: '1', recurrence_range: 'ALL' },
    { ...good, type: 'auth' },
    { ...good, evil: 1 },
  ];
  for (const b of bad) assert.equal(validateDelete(b).ok, false, JSON.stringify(b));
});
