// Calendar: pure helpers shared by the panel, the HUD chip, the server routes and their tests. No I/O.
// Times are shown in the browser's local zone. An all-day event is whole local days with an exclusive end (HA and iCalendar do the same).
import { isRecord } from '@/core/utils/guards.utils';

export const LOCAL_CALENDAR = 'local';
export const LOCAL_NAME = 'Dashboard calendar';
const MAX_RANGE_DAYS = 100;
export const MAX_TITLE = 200;
export const MAX_LOCATION = 200;
export const MAX_DESCRIPTION = 2000;
const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

/** One event as the dashboard shows it. `start`/`end` are epoch ms; an all-day event runs from local midnight to the local midnight after its last day. */
export type CalEvent = {
  id: string;
  calendar: string;
  uid?: string;
  recurrenceId?: string;
  rrule?: string;
  title: string;
  description: string;
  location: string;
  allDay: boolean;
  start: number;
  end: number;
};

// ---- dates (always local, DST-safe: days are built from y/m/d, never by adding 24 h) -------------------------------------------------

export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const startOfDay = (d: Date | number) => {
  const x = new Date(d);
  return new Date(x.getFullYear(), x.getMonth(), x.getDate());
};
export const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);
/** Monday of the week holding `d`. */
const weekStart = (d: Date) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));
export const sameDay = (a: Date, b: Date) => ymd(a) === ymd(b);
/** Whole calendar days from `a` to `b` (23 and 25 hour days count as one). */
export const daysBetween = (a: Date, b: Date) =>
  Math.round(
    (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
      Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) /
      DAY_MS,
  );

/** `YYYY-MM-DD` as a local midnight, or null when it is not a real date (Feb 30, year 0050, text). */
export function parseYmd(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d
    ? date
    : null;
}

/** Local time with its UTC offset, `2026-11-21T14:00:00+02:00`: an instant HA reads the same whatever its own zone is. */
export function toOffsetIso(d: Date): string {
  const off = -d.getTimezoneOffset();
  const abs = Math.abs(off);
  return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${off < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const fmtDay = (d: Date) =>
  `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
const fmtMonth = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

// ---- views and ranges ----------------------------------------------------------------------------------------------------------------

export type CalView = 'month' | 'week' | 'agenda';
const AGENDA_DAYS = 30;
export type Range = { start: Date; end: Date }; // end exclusive, both local midnights

/** The days a view needs events for. Month is the full 6 week grid (it shows the neighbouring months' days too). */
export function viewRange(view: CalView, anchor: Date): Range {
  if (view === 'month') {
    const start = weekStart(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
    return { start, end: addDays(start, 42) };
  }
  if (view === 'week') {
    const start = weekStart(anchor);
    return { start, end: addDays(start, 7) };
  }
  const start = startOfDay(anchor);
  return { start, end: addDays(start, AGENDA_DAYS) };
}

export const daysOf = (r: Range): Date[] =>
  Array.from({ length: daysBetween(r.start, r.end) }, (_, i) => addDays(r.start, i));

/** Everything the panel needs for a view: the month grid around the anchor (day dots, the mini month), widened to the view's own days. At most 72 days. */
export function panelRange(view: CalView, anchor: Date): Range {
  const grid = viewRange('month', anchor);
  const own = viewRange(view, anchor);
  return {
    start: own.start < grid.start ? own.start : grid.start,
    end: own.end > grid.end ? own.end : grid.end,
  };
}

/** Previous/next page of a view: a month, a week or a month of agenda. */
export function stepAnchor(view: CalView, anchor: Date, dir: 1 | -1): Date {
  if (view === 'month') return addMonths(anchor, dir);
  return addDays(anchor, dir * (view === 'week' ? 7 : AGENDA_DAYS));
}

/** Title above a view. */
export function viewTitle(view: CalView, anchor: Date): string {
  if (view === 'month') return fmtMonth(anchor);
  const { start, end } = viewRange(view, anchor);
  const last = addDays(end, -1);
  return `${fmtDay(start)} - ${fmtDay(last)}`;
}

/** Query-string pair for an events request. */
export const rangeQuery = (r: Range) => ({
  start: r.start.toISOString(),
  end: r.end.toISOString(),
});

/** A requested range: ISO times, end after start, at most 100 days (plus an hour for DST), sensible years. */
export function checkRange(
  startRaw: unknown,
  endRaw: unknown,
): { ok: true; start: number; end: number } | { ok: false; error: string } {
  if (typeof startRaw !== 'string' || typeof endRaw !== 'string')
    return { ok: false, error: 'start and end are required' };
  const start = Date.parse(startRaw);
  const end = Date.parse(endRaw);
  if (Number.isNaN(start) || Number.isNaN(end))
    return { ok: false, error: 'start and end must be dates' };
  if (end <= start) return { ok: false, error: 'end must be after start' };
  if (end - start > MAX_RANGE_DAYS * DAY_MS + 3_600_000)
    return { ok: false, error: `ask for at most ${MAX_RANGE_DAYS} days at a time` };
  const lo = Date.UTC(2000, 0, 1);
  const hi = Date.UTC(2101, 0, 1);
  if (start < lo || end > hi) return { ok: false, error: 'that date range is not supported' };
  return { ok: true, start, end };
}

// ---- events from Home Assistant ------------------------------------------------------------------------------------------------------

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

function when(v: unknown): { ms: number; allDay: boolean } | null {
  const o = typeof v === 'string' ? (v.length === 10 ? { date: v } : { dateTime: v }) : v;
  if (!isRecord(o)) return null;
  const w = o;
  if (typeof w.date === 'string') {
    const d = parseYmd(w.date);
    return d ? { ms: d.getTime(), allDay: true } : null;
  }
  if (typeof w.dateTime === 'string') {
    const ms = Date.parse(w.dateTime.replace(' ', 'T')); // Safari does not read "2026-11-21 14:00"
    return Number.isNaN(ms) ? null : { ms, allDay: false };
  }
  return null;
}

/** An event in HA's calendar format (`start`/`end` as `{ date }` or `{ dateTime }`) to ours. Null when it has no readable start. */
export function normaliseEvent(raw: unknown, calendar: string): CalEvent | null {
  if (!isRecord(raw)) return null;
  const r = raw;
  const s = when(r.start);
  if (!s) return null;
  const e = when(r.end);
  let end = e && e.allDay === s.allDay ? e.ms : s.ms;
  if (s.allDay ? end <= s.ms : end < s.ms)
    end = s.allDay ? addDays(new Date(s.ms), 1).getTime() : s.ms; // a whole-day event lasts at least its day
  const title = str(r.summary, MAX_TITLE).trim() || '(no title)';
  const uid = str(r.uid, 255) || undefined;
  const recurrenceId = str(r.recurrence_id, 100) || undefined;
  return {
    id: [calendar, uid ?? '', recurrenceId ?? '', s.ms, title].join('|'),
    calendar,
    uid,
    recurrenceId,
    rrule: str(r.rrule, 200) || undefined,
    title,
    description: str(r.description, MAX_DESCRIPTION),
    location: str(r.location, MAX_LOCATION),
    allDay: s.allDay,
    start: s.ms,
    end,
  };
}

export const normaliseAll = (raw: unknown, calendar: string): CalEvent[] =>
  Array.isArray(raw) ? raw.flatMap((r) => normaliseEvent(r, calendar) ?? []) : [];

const byTitle = (a: CalEvent, b: CalEvent) =>
  a.title.localeCompare(b.title) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
/** Inside one day: whole-day events first, then by start time. */
const compareInDay = (a: CalEvent, b: CalEvent) =>
  Number(b.allDay) - Number(a.allDay) || a.start - b.start || byTitle(a, b);
/** Across days: by start, a whole-day event before a timed one that starts at the same moment. */
const compareByStart = (a: CalEvent, b: CalEvent) =>
  a.start - b.start || Number(b.allDay) - Number(a.allDay) || byTitle(a, b);

/** Several lists into one: the same event (same id) once, in start order. */
export function mergeEvents(...lists: CalEvent[][]): CalEvent[] {
  const seen = new Map<string, CalEvent>();
  for (const list of lists) for (const ev of list) if (!seen.has(ev.id)) seen.set(ev.id, ev);
  return [...seen.values()].sort(compareByStart);
}

/** Does the event touch this local day? An all-day event ends at midnight exclusive, so it never leaks into the next day. */
export function overlapsDay(ev: CalEvent, day: Date): boolean {
  const lo = startOfDay(day).getTime();
  const hi = addDays(day, 1).getTime();
  return ev.start < hi && (ev.end > lo || (ev.end === ev.start && ev.start >= lo));
}

/** Events per local day (`YYYY-MM-DD`), each day sorted. A multi-day event appears on every day it covers. */
export function groupByDay(events: CalEvent[], days: Date[]): Map<string, CalEvent[]> {
  const out = new Map<string, CalEvent[]>();
  for (const d of days)
    out.set(ymd(d), events.filter((ev) => overlapsDay(ev, d)).sort(compareInDay));
  return out;
}

export const isRecurring = (ev: CalEvent) => !!(ev.rrule || ev.recurrenceId);

/** "Repeats weekly", "Repeats every 2 weeks" from an iCalendar rule; "Repeats" when the rule is unusual. */
export function rruleText(rrule?: string): string {
  if (!rrule) return '';
  const p: Record<string, string> = {};
  for (const part of rrule.split(';')) {
    const [k, v = ''] = part.split('=');
    p[k.trim().toUpperCase()] = v.trim().toUpperCase();
  }
  const units: Record<string, [string, string]> = {
    DAILY: ['daily', 'day'],
    WEEKLY: ['weekly', 'week'],
    MONTHLY: ['monthly', 'month'],
    YEARLY: ['yearly', 'year'],
  };
  const unit = Object.hasOwn(units, p.FREQ ?? '') ? units[p.FREQ] : null;
  if (!unit) return 'Repeats';
  const n = Math.floor(Number(p.INTERVAL));
  return n > 1 ? `Repeats every ${n} ${unit[1]}s` : `Repeats ${unit[0]}`;
}

// ---- wording -------------------------------------------------------------------------------------------------------------------------

/** "Fri 21 Nov, 14:00 - 15:30", "Fri 21 Nov, all day", "Fri 21 Nov to Sun 23 Nov, all day". */
export function describeWhen(ev: CalEvent): string {
  const s = new Date(ev.start);
  if (ev.allDay) {
    const last = addDays(new Date(ev.end), -1);
    return sameDay(s, last) ? `${fmtDay(s)}, all day` : `${fmtDay(s)} to ${fmtDay(last)}, all day`;
  }
  if (ev.end === ev.start) return `${fmtDay(s)}, ${hm(s)}`;
  const e = new Date(ev.end);
  return sameDay(s, e)
    ? `${fmtDay(s)}, ${hm(s)} - ${hm(e)}`
    : `${fmtDay(s)} ${hm(s)} - ${fmtDay(e)} ${hm(e)}`;
}

/** The short time label on a day: the start time, or "All day". */
export const timeLabel = (ev: CalEvent) => (ev.allDay ? 'All day' : hm(new Date(ev.start)));

/** "now", "in 35 min", "in 2 h", "tomorrow 09:00", "Mon 24 Nov 09:00" (no time for an all-day event). */
export function untilText(ev: CalEvent, now: number): string {
  const m = Math.round((ev.start - now) / 60_000);
  if (!ev.allDay) {
    if (m <= 0) return 'now';
    if (m < 60) return `in ${m} min`;
    if (sameDay(new Date(ev.start), new Date(now))) return `in ${Math.round(m / 60)} h`;
  }
  const s = new Date(ev.start);
  const day = daysBetween(new Date(now), s) === 1 ? 'tomorrow' : fmtDay(s);
  return ev.allDay ? day : `${day} ${hm(s)}`;
}

type NextUp = { event: CalEvent; kind: 'now' | 'today' | 'next' };

/**
 * What the HUD chip shows: a timed event happening now, else a timed one still to come today, else a whole-day event covering today,
 * else the next event of any kind. Ended events are ignored. Null when nothing is coming.
 */
export function nextUp(events: CalEvent[], now: number): NextUp | null {
  const today = new Date(now);
  let best: { rank: number; ev: CalEvent } | null = null;
  for (const ev of events) {
    if (ev.end <= now && !(ev.end === ev.start && ev.start >= now)) continue;
    const timed = !ev.allDay;
    const rank =
      timed && ev.start <= now
        ? 0
        : timed && sameDay(new Date(ev.start), today)
          ? 1
          : ev.allDay && ev.start <= now
            ? 2
            : 3;
    if (!best || rank < best.rank || (rank === best.rank && compareByStart(ev, best.ev) < 0))
      best = { rank, ev };
  }
  if (!best) return null;
  return { event: best.ev, kind: best.rank === 0 ? 'now' : best.rank === 2 ? 'today' : 'next' };
}

export function chipText(n: NextUp, now: number): string {
  if (n.kind === 'now') return `Now: ${n.event.title}`;
  if (n.kind === 'today') return `Today: ${n.event.title}`;
  return `Next: ${n.event.title} ${untilText(n.event, now)}`;
}

const CARD_TODAY_ROWS = 4;
const CARD_NEXT_ROWS = 3;

/** What the Live-view card lists: today's events that have not ended (whole-day ones first), or - when today is clear - the next few after it. Null when nothing is coming. */
export function cardEvents(
  events: CalEvent[],
  now: number,
): { title: 'Today' | 'Coming up'; list: CalEvent[]; more: number } | null {
  const today = new Date(now);
  const todays = events
    .filter((e) => overlapsDay(e, today) && (e.allDay || e.end > now || e.start >= now))
    .sort(compareInDay);
  if (todays.length)
    return {
      title: 'Today',
      list: todays.slice(0, CARD_TODAY_ROWS),
      more: Math.max(0, todays.length - CARD_TODAY_ROWS),
    };
  const tomorrow = addDays(startOfDay(today), 1).getTime();
  const later = events.filter((e) => e.start >= tomorrow).sort(compareByStart);
  return later.length
    ? {
        title: 'Coming up',
        list: later.slice(0, CARD_NEXT_ROWS),
        more: Math.max(0, later.length - CARD_NEXT_ROWS),
      }
    : null;
}

// ---- colours -------------------------------------------------------------------------------------------------------------------------

export const LOCAL_COLOR = '#5ad7ff';
/** Readable on the dark HUD (all at least 4.5:1 against the panel). */
const PALETTE = [
  '#ffb454',
  '#7bd88f',
  '#c792ea',
  '#ff7a9c',
  '#f2e16b',
  '#ff8a5c',
  '#6ea8ff',
  '#4fd1c5',
];

/** One colour per calendar. The dashboard calendar is the accent; the others take the palette in name order, so a colour does not move when another calendar is hidden. */
export function calendarColors(ids: string[]): Record<string, string> {
  const out: Record<string, string> = { [LOCAL_CALENDAR]: LOCAL_COLOR };
  [...new Set(ids)]
    .filter((id) => id !== LOCAL_CALENDAR)
    .sort()
    .forEach((id, i) => (out[id] = PALETTE[i % PALETTE.length]));
  return out;
}

type StateLike = { state: string; attributes: object };
/** Changes whenever a calendar entity's current/next event changes: the chip refetches when it does. */
export function calendarStateKey(states: Record<string, StateLike>): string {
  return Object.keys(states)
    .filter((id) => id.startsWith('calendar.'))
    .sort()
    .map((id) => {
      const { state, attributes } = states[id];
      const a = isRecord(attributes) ? attributes : {};
      return `${id}|${state}|${String(a.message ?? '')}|${String(a.start_time ?? '')}`;
    })
    .join('\n');
}
