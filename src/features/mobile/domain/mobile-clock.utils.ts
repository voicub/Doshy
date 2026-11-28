// The Clock card's pure parts: the safe list of second time zones, the time and date as words, and "how far ahead is that zone". No React, no browser: `Intl` only.
// A zone name only ever reaches `Intl` after it has been checked against this list, so a hand-edited dashboard cannot make the clock throw.

export type ClockChoice = { value: string; label: string };

/** A short, curated list (plain city names, an IANA id each). Empty value = no second clock. */
export const CLOCK_ZONE_CHOICES: readonly ClockChoice[] = [
  { value: '', label: 'None' },
  { value: 'Pacific/Honolulu', label: 'Honolulu' },
  { value: 'America/Anchorage', label: 'Anchorage' },
  { value: 'America/Los_Angeles', label: 'Los Angeles' },
  { value: 'America/Denver', label: 'Denver' },
  { value: 'America/Chicago', label: 'Chicago' },
  { value: 'America/Mexico_City', label: 'Mexico City' },
  { value: 'America/New_York', label: 'New York' },
  { value: 'America/Toronto', label: 'Toronto' },
  { value: 'America/Bogota', label: 'Bogota' },
  { value: 'America/Sao_Paulo', label: 'Sao Paulo' },
  { value: 'America/Argentina/Buenos_Aires', label: 'Buenos Aires' },
  { value: 'Atlantic/Reykjavik', label: 'Reykjavik' },
  { value: 'Europe/London', label: 'London' },
  { value: 'Europe/Lisbon', label: 'Lisbon' },
  { value: 'Europe/Paris', label: 'Paris' },
  { value: 'Europe/Berlin', label: 'Berlin' },
  { value: 'Europe/Rome', label: 'Rome' },
  { value: 'Europe/Madrid', label: 'Madrid' },
  { value: 'Europe/Amsterdam', label: 'Amsterdam' },
  { value: 'Europe/Stockholm', label: 'Stockholm' },
  { value: 'Europe/Warsaw', label: 'Warsaw' },
  { value: 'Europe/Bucharest', label: 'Bucharest' },
  { value: 'Europe/Athens', label: 'Athens' },
  { value: 'Europe/Helsinki', label: 'Helsinki' },
  { value: 'Europe/Istanbul', label: 'Istanbul' },
  { value: 'Europe/Moscow', label: 'Moscow' },
  { value: 'Africa/Cairo', label: 'Cairo' },
  { value: 'Africa/Lagos', label: 'Lagos' },
  { value: 'Africa/Johannesburg', label: 'Johannesburg' },
  { value: 'Asia/Dubai', label: 'Dubai' },
  { value: 'Asia/Tehran', label: 'Tehran' },
  { value: 'Asia/Karachi', label: 'Karachi' },
  { value: 'Asia/Kolkata', label: 'Mumbai and Delhi' },
  { value: 'Asia/Dhaka', label: 'Dhaka' },
  { value: 'Asia/Bangkok', label: 'Bangkok' },
  { value: 'Asia/Singapore', label: 'Singapore' },
  { value: 'Asia/Hong_Kong', label: 'Hong Kong' },
  { value: 'Asia/Shanghai', label: 'Shanghai' },
  { value: 'Asia/Seoul', label: 'Seoul' },
  { value: 'Asia/Tokyo', label: 'Tokyo' },
  { value: 'Australia/Perth', label: 'Perth' },
  { value: 'Australia/Sydney', label: 'Sydney' },
  { value: 'Pacific/Auckland', label: 'Auckland' },
];

const ZONES = new Set(CLOCK_ZONE_CHOICES.map((c) => c.value).filter(Boolean));

/** A zone id from the safe list, else "" (no second clock). */
export const cleanClockZone = (raw: unknown): string =>
  typeof raw === 'string' && ZONES.has(raw) ? raw : '';
export const clockZoneLabel = (zone: string): string =>
  zone ? (CLOCK_ZONE_CHOICES.find((c) => c.value === zone)?.label ?? '') : '';

export type ClockHours = 'auto' | '12' | '24';

export type ClockParts = {
  /** "09" or "9" (12 hour has no leading zero), then minutes "05" */
  hour: string;
  minute: string;
  second: string;
  /** "AM" / "PM" in 12 hour, else "" */
  period: string;
  /** "Saturday, 28 November" in the reader's language */
  date: string;
  /** the calendar day in that zone, "2026-11-28": to compare days between zones */
  day: string;
};

type Opts = { zone?: string; hours?: ClockHours; locale?: string };

const two = (n: string) => n.padStart(2, '0');

/** Building an Intl formatter costs more than using it, and a clock asks every second: one per (language, zone, options). The set is bounded by the zone list. */
const formats = new Map<string, Intl.DateTimeFormat>();
function format(locale: string | undefined, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale ?? ''}|${JSON.stringify(opts)}`;
  let f = formats.get(key);
  if (!f) formats.set(key, (f = new Intl.DateTimeFormat(locale, opts)));
  return f;
}

/** The clock face for an instant: hour, minute, second, AM/PM, a date line and the day key, in `zone` (the device's own zone when empty or not on the list). */
export function clockParts(
  at: number,
  { zone = '', hours = 'auto', locale }: Opts = {},
): ClockParts {
  const timeZone = cleanClockZone(zone) || undefined;
  const base: Intl.DateTimeFormatOptions = { timeZone };
  const hour12 = hours === 'auto' ? undefined : hours === '12';
  const time = format(locale, {
    ...base,
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12,
  }).formatToParts(at);
  const get = (type: string) => time.find((p) => p.type === type)?.value ?? '';
  const twelve = get('dayPeriod') !== '';
  const date = format(locale, { ...base, weekday: 'long', day: 'numeric', month: 'long' }).format(
    at,
  );
  const ymd = format('en-CA', {
    ...base,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
  return {
    hour: twelve ? get('hour') : two(get('hour')),
    minute: two(get('minute')),
    second: two(get('second')),
    period: twelve ? get('dayPeriod').toUpperCase() : '',
    date,
    day: ymd,
  };
}

/** "Today", "Tomorrow" or "Yesterday" for a second zone, from the two day keys (never a date nobody asked for). */
export function dayWord(otherDay: string, localDay: string): string {
  if (otherDay === localDay) return 'Today';
  return otherDay > localDay ? 'Tomorrow' : 'Yesterday';
}
