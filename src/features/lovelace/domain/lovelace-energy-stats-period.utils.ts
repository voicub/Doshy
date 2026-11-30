// Calendar periods for the energy statistics cards: a day, week, month or year in the viewer's local time, the buckets inside it (day = hours, week and month = days, year =
// months), stepping to the previous or next one, zooming into a bar and short labels. Pure: only `Date` arithmetic. Hourly buckets are exact one hour steps from local midnight
// (a day with a clock change simply has 23 or 25 of them); the longer ones step by calendar fields, so they always start at a local midnight.

export const STATS_UNITS = ['day', 'week', 'month', 'year'] as const;
export type StatsUnit = (typeof STATS_UNITS)[number];

/** One calendar period: its unit and the local start of it (ms). */
export type StatsPeriod = { unit: StatsUnit; start: number };
export type StatsBucket = { start: number; end: number };
/** Home Assistant's name of the statistics period matching a bucket size. */
export type StatsGrain = 'hour' | 'day' | 'month';

const HOUR_MS = 3_600_000;

/** Monday, Sunday or Saturday: `getDay()` numbers (0 = Sunday). */
export const WEEK_STARTS = { monday: 1, sunday: 0, saturday: 6 } as const;
export type WeekStart = keyof typeof WEEK_STARTS;

export function startOfUnit(unit: StatsUnit, t: number, firstWeekday = 1): number {
  const d = new Date(t);
  const y = d.getFullYear();
  const m = d.getMonth();
  const day = d.getDate();
  if (unit === 'day') return new Date(y, m, day).getTime();
  if (unit === 'week') return new Date(y, m, day - ((d.getDay() - firstWeekday + 7) % 7)).getTime();
  if (unit === 'month') return new Date(y, m, 1).getTime();
  return new Date(y, 0, 1).getTime();
}

/** The start of the period `n` units after the one starting at `start` (n may be negative). */
export function stepStart(unit: StatsUnit, start: number, n = 1): number {
  const d = new Date(start);
  const y = d.getFullYear();
  const m = d.getMonth();
  const day = d.getDate();
  if (unit === 'day') return new Date(y, m, day + n).getTime();
  if (unit === 'week') return new Date(y, m, day + 7 * n).getTime();
  if (unit === 'month') return new Date(y, m + n, 1).getTime();
  return new Date(y + n, 0, 1).getTime();
}

export const periodAt = (unit: StatsUnit, t: number, firstWeekday = 1): StatsPeriod => ({
  unit,
  start: startOfUnit(unit, t, firstWeekday),
});
export const periodEnd = (p: StatsPeriod): number => stepStart(p.unit, p.start, 1);
export const shiftPeriod = (p: StatsPeriod, n: number): StatsPeriod => ({
  unit: p.unit,
  start: stepStart(p.unit, p.start, n),
});
/** Stable text identity of a period (cache keys, DOM keys). */
export const periodKey = (p: StatsPeriod): string => `${p.unit}${p.start}`;

export const containsTime = (p: StatsPeriod, t: number): boolean =>
  t >= p.start && t < periodEnd(p);
export const isCurrent = (p: StatsPeriod, now: number): boolean => containsTime(p, now);
/** Going forward is allowed while the next period has already begun. */
export const canGoNext = (p: StatsPeriod, now: number): boolean => periodEnd(p) <= now;

/** The bucket size of a unit as Home Assistant's statistics period. */
export const grainOf = (unit: StatsUnit): StatsGrain =>
  unit === 'day' ? 'hour' : unit === 'year' ? 'month' : 'day';

/** The buckets of a period, contiguous from its start to its end. */
export function bucketsOf(p: StatsPeriod): StatsBucket[] {
  const end = periodEnd(p);
  const out: StatsBucket[] = [];
  const grain = grainOf(p.unit);
  for (let t = p.start; t < end;) {
    const next =
      grain === 'hour'
        ? Math.min(end, t + HOUR_MS)
        : stepStart(grain === 'day' ? 'day' : 'month', t, 1);
    out.push({ start: t, end: next });
    t = next;
  }
  return out;
}

/** How many buckets have ended by `now` (the one still running does not count): for comparing a running period with the previous one like for like. */
export function completedBuckets(p: StatsPeriod, now: number): number {
  return bucketsOf(p).filter((b) => b.end <= now).length;
}

/** The finer period a bar leads to (a year bar its month, a month or week bar its day), or null for an hour. */
export function zoomTarget(unit: StatsUnit, bucket: StatsBucket): StatsPeriod | null {
  if (unit === 'year') return { unit: 'month', start: bucket.start };
  if (unit === 'month' || unit === 'week') return { unit: 'day', start: bucket.start };
  return null;
}

// ---- text -----------------------------------------------------------------------------------------------------------------------------

const fmt = (t: number, locale: string | undefined, o: Intl.DateTimeFormatOptions): string => {
  try {
    return new Date(t).toLocaleDateString(locale, o);
  } catch {
    return new Date(t).toISOString().slice(0, 10);
  }
};

/** A title for the period: Today, Yesterday, `Mon 12 Mar`, `9 - 15 Mar`, `March 2026`, `2026`. */
export function periodLabel(
  p: StatsPeriod,
  now: number,
  locale?: string,
  names: { today?: string; yesterday?: string } = {},
): string {
  const sameYear = new Date(p.start).getFullYear() === new Date(now).getFullYear();
  if (p.unit === 'day') {
    const today = startOfUnit('day', now);
    if (p.start === today) return names.today ?? 'Today';
    if (p.start === stepStart('day', today, -1)) return names.yesterday ?? 'Yesterday';
    return fmt(p.start, locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      ...(sameYear ? {} : { year: 'numeric' }),
    });
  }
  if (p.unit === 'week') {
    const last = stepStart('day', periodEnd(p), -1);
    const o: Intl.DateTimeFormatOptions = {
      day: 'numeric',
      month: 'short',
      ...(sameYear ? {} : { year: 'numeric' }),
    };
    try {
      return new Intl.DateTimeFormat(locale, o).formatRange(p.start, last);
    } catch {
      return `${fmt(p.start, locale, o)} - ${fmt(last, locale, o)}`;
    }
  }
  if (p.unit === 'month') return fmt(p.start, locale, { month: 'long', year: 'numeric' });
  return fmt(p.start, locale, { year: 'numeric' });
}

/** A short axis label of a bucket of a period: hour `14`, weekday for a week, day number for a month, month name for a year. */
export function bucketLabel(unit: StatsUnit, b: StatsBucket, locale?: string): string {
  const d = new Date(b.start);
  if (unit === 'day') return String(d.getHours()).padStart(2, '0');
  if (unit === 'week') return fmt(b.start, locale, { weekday: 'short' });
  if (unit === 'month') return String(d.getDate());
  return fmt(b.start, locale, { month: 'short' });
}

/** A full title of a bucket for tooltips: `14:00 - 15:00`, `Tue 3 Mar`, `March 2026`. */
export function bucketTitle(unit: StatsUnit, b: StatsBucket, locale?: string): string {
  if (unit === 'day') {
    const time = (t: number) =>
      new Date(t).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
    return `${time(b.start)} - ${time(b.end)}`;
  }
  if (unit === 'year') return fmt(b.start, locale, { month: 'long', year: 'numeric' });
  return fmt(b.start, locale, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** How many axis labels fit: every `step`-th bucket gets one so labels never touch (`minPx` of room per label). */
export function labelStep(count: number, widthPx: number, minPx: number): number {
  if (count <= 0 || widthPx <= 0) return 1;
  const fit = Math.max(1, Math.floor(widthPx / Math.max(1, minPx)));
  return Math.max(1, Math.ceil(count / fit));
}
