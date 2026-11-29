// Calendar input: judging an event before it is stored or sent, the "Add event" form, the delete request and calendar entity checks. Pure, no I/O.
import { isRecord } from '@/core/utils/guards.utils';
import {
  addDays,
  daysBetween,
  hm,
  MAX_DESCRIPTION,
  MAX_LOCATION,
  MAX_TITLE,
  parseYmd,
  sameDay,
  toOffsetIso,
  ymd,
  type CalEvent,
} from '@/features/calendar/domain/calendar.utils';

/** A new event, ready to store. All-day: `start`/`end` are `YYYY-MM-DD` with `end` the day after the last day. Timed: ISO times with an offset. */
export type EventInput = {
  title: string;
  allDay: boolean;
  start: string;
  end: string;
  description: string;
  location: string;
};
type Checked<T> = { ok: true; value: T } | { ok: false; error: string };
const OFFSET_ISO = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;
// eslint-disable-next-line no-control-regex
const CONTROL_EXCEPT_NEWLINE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const YEAR_LO = Date.UTC(2000, 0, 1);
const YEAR_HI = Date.UTC(2101, 0, 1);

/** The one place an event is judged, used by the form before sending and by the server before storing. Messages are for the person. */
export function checkEventInput(raw: unknown): Checked<EventInput> {
  if (!raw || typeof raw !== 'object')
    return { ok: false, error: 'Something is missing from this event.' };
  const r = isRecord(raw) ? raw : {};
  const title = typeof r.title === 'string' ? r.title.trim() : '';
  if (!title) return { ok: false, error: 'Give the event a name.' };
  if (title.length > MAX_TITLE || CONTROL.test(title))
    return { ok: false, error: `The name must be one line of at most ${MAX_TITLE} characters.` };
  const location = typeof r.location === 'string' ? r.location.trim() : '';
  if (location.length > MAX_LOCATION || CONTROL.test(location))
    return {
      ok: false,
      error: `The place must be one line of at most ${MAX_LOCATION} characters.`,
    };
  const description = typeof r.description === 'string' ? r.description.trim() : '';
  if (description.length > MAX_DESCRIPTION || CONTROL_EXCEPT_NEWLINE.test(description))
    return { ok: false, error: `The notes are too long (${MAX_DESCRIPTION} characters at most).` };
  if (typeof r.allDay !== 'boolean')
    return { ok: false, error: 'Say whether the event lasts all day.' };
  if (typeof r.start !== 'string' || typeof r.end !== 'string')
    return { ok: false, error: 'Pick when the event starts and ends.' };
  let start: number;
  let end: number;
  if (r.allDay) {
    const s = parseYmd(r.start);
    const e = parseYmd(r.end);
    if (!s || !e) return { ok: false, error: 'Pick a start and an end date.' };
    [start, end] = [s.getTime(), e.getTime()];
    if (end <= start) return { ok: false, error: 'The last day must not be before the first day.' };
  } else {
    if (!OFFSET_ISO.test(r.start) || !OFFSET_ISO.test(r.end))
      return { ok: false, error: 'Pick a start and an end time.' };
    [start, end] = [Date.parse(r.start), Date.parse(r.end)];
    if (Number.isNaN(start) || Number.isNaN(end))
      return { ok: false, error: 'Pick a start and an end time.' };
    if (end <= start) return { ok: false, error: 'The event must end after it starts.' };
  }
  if (start < YEAR_LO || end > YEAR_HI)
    return { ok: false, error: 'Pick a date between 2000 and 2100.' };
  return {
    ok: true,
    value: { title, allDay: r.allDay, start: r.start, end: r.end, description, location },
  };
}

/** What the "Add event" form holds: native date and time input values. For an all-day event `endDate` is the last day (inclusive). */
export type EventForm = {
  title: string;
  allDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  description: string;
  location: string;
};

/** A fresh form for `day`: starts at the next full hour when `day` is today, else at 09:00, and lasts an hour. */
export function defaultForm(day: Date, now: Date = new Date()): EventForm {
  const start = sameDay(day, now)
    ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1)
    : new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9);
  const end = new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate(),
    start.getHours() + 1,
  );
  return {
    title: '',
    allDay: false,
    startDate: ymd(start),
    startTime: hm(start),
    endDate: ymd(end),
    endTime: hm(end),
    description: '',
    location: '',
  };
}

function localTime(date: string, time: string): Date | null {
  const d = parseYmd(date);
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), Number(m[1]), Number(m[2]));
}

/** Change some fields of the form. Moving the start moves the end with it (the event keeps its length); a one-day-or-more event never ends before it starts. */
export function editForm(f: EventForm, patch: Partial<EventForm>): EventForm {
  const next = { ...f, ...patch };
  const movedStart = patch.startDate !== undefined || patch.startTime !== undefined;
  if (!movedStart && patch.allDay === undefined) return next;
  if (next.allDay) {
    const [s, e, oldS] = [parseYmd(next.startDate), parseYmd(next.endDate), parseYmd(f.startDate)];
    const oldE = parseYmd(f.endDate);
    if (!s) return next;
    if (movedStart && oldS && oldE && !f.allDay === false)
      return { ...next, endDate: ymd(addDays(s, Math.max(0, daysBetween(oldS, oldE)))) };
    return !e || e < s ? { ...next, endDate: next.startDate } : next;
  }
  const s = localTime(next.startDate, next.startTime);
  if (!s) return next;
  const [oldS, oldE] = [localTime(f.startDate, f.startTime), localTime(f.endDate, f.endTime)];
  const length =
    movedStart && oldS && oldE && oldE > oldS ? oldE.getTime() - oldS.getTime() : 60 * 60_000;
  const e = localTime(next.endDate, next.endTime);
  if (!movedStart && e && e > s) return next;
  const end = new Date(s.getTime() + length);
  return { ...next, endDate: ymd(end), endTime: hm(end) };
}

/** The form to an event to send, or the sentence to show the person. */
export function formToInput(f: EventForm): Checked<EventInput> {
  let start: string;
  let end: string;
  if (f.allDay) {
    const s = parseYmd(f.startDate);
    const e = parseYmd(f.endDate);
    if (!s || !e) return { ok: false, error: 'Pick a start and an end date.' };
    if (e < s) return { ok: false, error: 'The last day must not be before the first day.' };
    [start, end] = [ymd(s), ymd(addDays(e, 1))];
  } else {
    const s = localTime(f.startDate, f.startTime);
    const e = localTime(f.endDate, f.endTime);
    if (!s || !e) return { ok: false, error: 'Pick a start and an end time.' };
    if (e <= s) return { ok: false, error: 'The event must end after it starts.' };
    [start, end] = [toOffsetIso(s), toOffsetIso(e)];
  }
  return checkEventInput({
    title: f.title,
    allDay: f.allDay,
    start,
    end,
    description: f.description,
    location: f.location,
  });
}

/** The `calendar.create_event` service data for a checked event (HA's own field names). */
export function createEventData(e: EventInput): Record<string, unknown> {
  return {
    summary: e.title,
    ...(e.allDay
      ? { start_date: e.start, end_date: e.end }
      : { start_date_time: e.start, end_date_time: e.end }),
    ...(e.description ? { description: e.description } : {}),
    ...(e.location ? { location: e.location } : {}),
  };
}

export type DeleteScope = 'this' | 'future' | 'all';
export type DeleteBody = {
  entity_id: string;
  uid: string;
  recurrence_id?: string;
  recurrence_range?: 'THIS_AND_FUTURE';
};

/** The body for POST /api/ha/calendar/delete. A one-off event ignores `scope`; for a repeating one: this occurrence, this and later ones, or the whole series. */
export function deleteBody(ev: CalEvent, scope: DeleteScope): DeleteBody | null {
  if (!ev.uid || !ev.calendar.startsWith('calendar.')) return null;
  const base = { entity_id: ev.calendar, uid: ev.uid };
  if (!ev.recurrenceId || scope === 'all') return base;
  return scope === 'future'
    ? { ...base, recurrence_id: ev.recurrenceId, recurrence_range: 'THIS_AND_FUTURE' }
    : { ...base, recurrence_id: ev.recurrenceId };
}

/** The WebSocket message that deletes an event in Home Assistant. */
export type DeleteCommand = { type: 'calendar/event/delete' } & DeleteBody;

const CALENDAR_ENTITY = /^calendar\.[a-z0-9_]{1,80}$/;
export const isCalendarEntity = (v: unknown): v is string =>
  typeof v === 'string' && CALENDAR_ENTITY.test(v);

/** Strict check of a delete request; returns the WebSocket message to send to HA. */
export function validateDelete(body: unknown): Checked<DeleteCommand> {
  const b = isRecord(body) ? body : {};
  if (!isCalendarEntity(b.entity_id))
    return { ok: false, error: 'entity_id must be a calendar entity' };
  if (typeof b.uid !== 'string' || b.uid.length < 1 || b.uid.length > 255 || CONTROL.test(b.uid))
    return { ok: false, error: 'uid must be 1-255 characters' };
  const out: DeleteCommand = { type: 'calendar/event/delete', entity_id: b.entity_id, uid: b.uid };
  if (b.recurrence_id !== undefined) {
    if (
      typeof b.recurrence_id !== 'string' ||
      b.recurrence_id.length < 1 ||
      b.recurrence_id.length > 100 ||
      CONTROL.test(b.recurrence_id)
    )
      return { ok: false, error: 'recurrence_id must be 1-100 characters' };
    out.recurrence_id = b.recurrence_id;
  }
  if (b.recurrence_range !== undefined) {
    if (b.recurrence_range !== 'THIS_AND_FUTURE' || out.recurrence_id === undefined)
      return {
        ok: false,
        error: 'recurrence_range must be THIS_AND_FUTURE and needs a recurrence_id',
      };
    out.recurrence_range = 'THIS_AND_FUTURE';
  }
  const extra = Object.keys(b).filter(
    (k) => !['entity_id', 'uid', 'recurrence_id', 'recurrence_range'].includes(k),
  );
  return extra.length
    ? { ok: false, error: `unexpected field "${extra[0]}"` }
    : { ok: true, value: out };
}
