// The clock logic of doshy-clock and doshy-hero: the time in any time zone as plain numbers, 12 or 24 hours, day parts and greetings, date patterns, hand angles, sun times and
// the weather icon. Pure (only `Intl`); an unknown time zone falls back to the browser's own.

export type ClockParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0 = Sunday */ weekday: number;
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const formatters = new Map<string, Intl.DateTimeFormat>();

const zoneFormat = (tz: string | undefined): Intl.DateTimeFormat => {
  const key = tz ?? '';
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      ...(tz ? { timeZone: tz } : {}),
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      weekday: 'short',
    });
    formatters.set(key, f);
  }
  return f;
};

/** Is this an IANA time zone name the browser knows (`Europe/Bucharest`)? Empty counts as valid (the local zone). */
export function isValidZone(tz: string | undefined): boolean {
  if (!tz) return true;
  try {
    zoneFormat(tz);
    return true;
  } catch {
    return false;
  }
}

/** The wall clock of `now` (ms) in a time zone (the browser's own when `tz` is empty or unknown). */
export function clockParts(now: number, tz?: string): ClockParts {
  const f = isValidZone(tz) ? zoneFormat(tz) : zoneFormat(undefined);
  const get: Record<string, string> = {};
  for (const p of f.formatToParts(new Date(now))) get[p.type] = p.value;
  return {
    year: Number(get.year),
    month: Number(get.month),
    day: Number(get.day),
    hour: Number(get.hour) % 24,
    minute: Number(get.minute),
    second: Number(get.second),
    weekday: Math.max(0, WEEKDAYS.indexOf(get.weekday)),
  };
}

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';
export const DAY_PARTS: readonly DayPart[] = ['morning', 'afternoon', 'evening', 'night'];

/** Night 22:00 to 04:59, morning to 11:59, afternoon to 16:59, evening to 21:59. */
export function dayPart(hour: number): DayPart {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 22 || h < 5) return 'night';
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

export type GreetingTexts = Record<DayPart, string>;
export const DEFAULT_GREETINGS: GreetingTexts = {
  morning: 'Good morning',
  afternoon: 'Good afternoon',
  evening: 'Good evening',
  night: 'Good night',
};

/** The greeting for an hour, with the person's name when there is one (`Good evening, Anna`). Empty texts fall back to the defaults. */
export function greeting(hour: number, name?: string, texts: Partial<GreetingTexts> = {}): string {
  const part = dayPart(hour);
  const g = texts[part]?.trim() || DEFAULT_GREETINGS[part];
  return name?.trim() ? `${g}, ${name.trim()}` : g;
}

/** The first word of a person's name (`Anna Smith` -> `Anna`). */
export const firstName = (name: string | undefined): string =>
  (name ?? '').trim().split(/\s+/)[0] ?? '';

export type ClockDigits = { h: string; m: string; s: string; suffix: string };

/** The digits of a time as text: 24 hour `07:05`, 12 hour `7:05 PM` (no leading zero on the hour). */
export function clockDigits(p: ClockParts, hour12: boolean): ClockDigits {
  const pad = (n: number) => String(n).padStart(2, '0');
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  return {
    h: hour12 ? String(h12) : pad(p.hour),
    m: pad(p.minute),
    s: pad(p.second),
    suffix: hour12 ? (p.hour >= 12 ? 'PM' : 'AM') : '',
  };
}

/** `auto` follows the locale (the browser's own preference), `12` and `24` are what they say. */
export function wants12h(format: string | undefined, localeTime?: string): boolean {
  if (format === '12h' || format === '12') return true;
  if (format === '24h' || format === '24') return false;
  if (localeTime === '12') return true;
  if (localeTime === '24') return false;
  return !/^h23|^h24/.test(
    new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle ?? 'h23',
  );
}

/** A short clock text for chips (sunrise, a world clock): `07:12` or `7:12 PM`. */
export function shortTime(ms: number, tz: string | undefined, hour12: boolean): string {
  const d = clockDigits(clockParts(ms, tz), hour12);
  return `${d.h}:${d.m}${d.suffix ? ` ${d.suffix}` : ''}`;
}

export const DEFAULT_DATE_PATTERN = 'dddd, D MMMM';
const TOKEN = /dddd|ddd|MMMM|MMM|MM|M|YYYY|YY|DD|D/g;

/** A date written by a pattern: `dddd` Monday, `ddd` Mon, `D` 5, `DD` 05, `M` 3, `MM` 03, `MMM` Mar, `MMMM` March, `YY` 26, `YYYY` 2026. Names follow `locale`. */
export function formatDate(
  now: number,
  tz: string | undefined,
  locale: string | undefined,
  pattern: string = DEFAULT_DATE_PATTERN,
): string {
  const p = clockParts(now, tz);
  const zone = isValidZone(tz) && tz ? { timeZone: tz } : {};
  const name = (opts: Intl.DateTimeFormatOptions): string => {
    try {
      return new Intl.DateTimeFormat(locale, { ...zone, ...opts }).format(new Date(now));
    } catch {
      return new Intl.DateTimeFormat('en-US', { ...zone, ...opts }).format(new Date(now));
    }
  };
  const pad = (n: number) => String(n).padStart(2, '0');
  return pattern.replace(TOKEN, (t) => {
    switch (t) {
      case 'dddd':
        return name({ weekday: 'long' });
      case 'ddd':
        return name({ weekday: 'short' });
      case 'MMMM':
        return name({ month: 'long' });
      case 'MMM':
        return name({ month: 'short' });
      case 'MM':
        return pad(p.month);
      case 'M':
        return String(p.month);
      case 'YYYY':
        return String(p.year);
      case 'YY':
        return pad(p.year % 100);
      case 'DD':
        return pad(p.day);
      default:
        return String(p.day);
    }
  });
}

/** Degrees of the three hands (the hour hand and minute hand move smoothly between marks). */
export const handAngles = (p: ClockParts): { hour: number; minute: number; second: number } => ({
  hour: (p.hour % 12) * 30 + p.minute * 0.5,
  minute: p.minute * 6 + p.second * 0.1,
  second: p.second * 6,
});

/** The angle equal to `target` (mod 360) nearest above `prev`, so a hand passing 12 keeps turning forward instead of whirling back. */
export function unwrapAngle(prev: number, target: number): number {
  const base = target % 360;
  let a = base + Math.floor(prev / 360) * 360;
  if (a < prev - 180) a += 360;
  if (a > prev + 180) a -= 360;
  return a;
}

/** Milliseconds until the next whole `stepMs` boundary of the clock (so a seconds clock ticks on the second, a minute clock on the minute), never 0. */
export const msToNextTick = (now: number, stepMs: number): number =>
  stepMs - (now % stepMs) || stepMs;

export type SunTimes = { rising?: number; setting?: number };
const ms = (v: unknown): number | undefined => {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : undefined;
};
/** The next sunrise and sunset (ms) from the attributes of `sun.sun`. */
export const sunTimes = (attributes: Record<string, unknown> | undefined): SunTimes => ({
  rising: ms(attributes?.next_rising),
  setting: ms(attributes?.next_setting),
});

export type SunEvent = { kind: 'rising' | 'setting'; at: number };
/** The upcoming sun events, soonest first (up to two). */
export function sunEvents(t: SunTimes, now: number): SunEvent[] {
  const out: SunEvent[] = [];
  if (t.rising !== undefined && t.rising >= now) out.push({ kind: 'rising', at: t.rising });
  if (t.setting !== undefined && t.setting >= now) out.push({ kind: 'setting', at: t.setting });
  return out.sort((a, b) => a.at - b.at);
}

const WEATHER_ICON: Record<string, string> = {
  'clear-night': 'mdi:weather-night',
  cloudy: 'mdi:weather-cloudy',
  exceptional: 'mdi:alert-circle-outline',
  fog: 'mdi:weather-fog',
  hail: 'mdi:weather-hail',
  lightning: 'mdi:weather-lightning',
  'lightning-rainy': 'mdi:weather-lightning-rainy',
  partlycloudy: 'mdi:weather-partly-cloudy',
  pouring: 'mdi:weather-pouring',
  rainy: 'mdi:weather-rainy',
  snowy: 'mdi:weather-snowy',
  'snowy-rainy': 'mdi:weather-snowy-rainy',
  sunny: 'mdi:weather-sunny',
  windy: 'mdi:weather-windy',
  'windy-variant': 'mdi:weather-windy-variant',
};
export const weatherIcon = (condition: string | undefined): string =>
  WEATHER_ICON[condition ?? ''] ?? 'mdi:weather-partly-cloudy';
