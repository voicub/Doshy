import { durationText } from '@/features/lovelace/domain/lovelace-format.utils';
import type { Segment } from '@/features/lovelace/domain/lovelace-series.utils';

// The visible time of the timeline card and how it pans and zooms, and the words for a segment and for the window. Pure.

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

export const TIMELINE_PERIODS = ['hour', '6h', 'day', 'week'] as const;
export type TimelinePeriod = (typeof TIMELINE_PERIODS)[number];
export const PERIOD_MS: Record<TimelinePeriod, number> = {
  hour: HOUR,
  '6h': 6 * HOUR,
  day: DAY,
  week: 7 * DAY,
};
export const PERIOD_LABEL: Record<TimelinePeriod, string> = {
  hour: 'Last hour',
  '6h': 'Last 6 hours',
  day: 'Last 24 hours',
  week: 'Last 7 days',
};

/** The closest the window zooms in and the furthest it zooms out, and how far back it pans. */
export const MIN_SPAN_MS = 5 * MINUTE;
export const MAX_SPAN_MS = 31 * DAY;
export const MAX_PAST_MS = 400 * DAY;

// ---- the window ---------------------------------------------------------------------------------------------------------------

/** The visible time: `span` ms long, ending at `end`, or ending now (`end` null) so it follows the clock. */
export type Range = { span: number; end: number | null };
export type Win = { from: number; to: number };

export const windowOf = (r: Range, now: number): Win => {
  const to = r.end ?? now;
  return { from: to - r.span, to };
};
export const defaultRange = (period: TimelinePeriod): Range => ({
  span: PERIOD_MS[period],
  end: null,
});

const clampSpan = (span: number): number => Math.min(MAX_SPAN_MS, Math.max(MIN_SPAN_MS, span));
/** The window never ends in the future and never starts before MAX_PAST_MS ago. An end within a second of now follows the clock again. */
function settle(span: number, end: number, now: number): Range {
  const s = clampSpan(span);
  const e = Math.max(now - MAX_PAST_MS + s, Math.min(now, end));
  return { span: s, end: e >= now - 1000 ? null : e };
}

/** Dragging by `dxFraction` of the plot width to the right moves back in time. */
export const panRange = (r: Range, dxFraction: number, now: number): Range =>
  settle(r.span, (r.end ?? now) - dxFraction * r.span, now);

/** Zoom by `factor` (below 1 in, above 1 out) keeping the instant at `anchor` (0..1 across the plot) where it is. */
export function zoomRange(r: Range, factor: number, anchor: number, now: number): Range {
  const end = r.end ?? now;
  const span = clampSpan(r.span * factor);
  const a = Math.min(1, Math.max(0, anchor));
  const at = end - r.span + a * r.span;
  return settle(span, at + (1 - a) * span, now);
}

export const sameRange = (a: Range, b: Range): boolean => a.span === b.span && a.end === b.end;

// ---- text -------------------------------------------------------------------------------------------------------------------

const DATE_OPTS: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' };
const TIME_OPTS: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hour12: false };

const formats = new Map<string, Intl.DateTimeFormat>();
/** One formatter per locale and kind: a lane of hundreds of segments writes hundreds of tooltips. */
function formatter(kind: 'date' | 'time', locale?: string): Intl.DateTimeFormat {
  const key = `${kind}|${locale ?? ''}`;
  let f = formats.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, kind === 'date' ? DATE_OPTS : TIME_OPTS);
    formats.set(key, f);
  }
  return f;
}

/** `12:03`, or `Mon 3 Nov 12:03` when `withDate`. */
export function clockText(t: number, withDate: boolean, locale?: string): string {
  try {
    const time = formatter('time', locale).format(t);
    return withDate ? `${formatter('date', locale).format(t)} ${time}` : time;
  } catch {
    return new Date(t).toISOString().slice(11, 16);
  }
}

/** The tooltip of a segment: the state, when it lasted (with dates when it crosses midnight or the window is longer than a day) and for how long. `now`: a segment that runs to it reads `to now`. */
export function segmentTip(
  seg: Segment,
  label: string,
  now: number,
  windowMs: number,
  locale?: string,
): string {
  const crosses =
    new Date(seg.start).toDateString() !== new Date(seg.end).toDateString() ||
    windowMs > DAY ||
    new Date(seg.end).toDateString() !== new Date(now).toDateString();
  const end = seg.end >= now ? 'now' : clockText(seg.end, crosses, locale);
  return `${label}\n${clockText(seg.start, crosses, locale)} to ${end}\n${durationText((seg.end - seg.start) / 1000)}`;
}

/** The window as words: `Mon 3 Nov 12:00 to 18:00` or `Last 24 hours` while it follows the clock at the period's own span. */
export function rangeText(r: Range, win: Win, period: TimelinePeriod, locale?: string): string {
  if (r.end === null && r.span === PERIOD_MS[period]) return PERIOD_LABEL[period];
  const dated =
    r.span > DAY || new Date(win.from).toDateString() !== new Date(win.to).toDateString();
  return `${clockText(win.from, dated, locale)} to ${r.end === null ? 'now' : clockText(win.to, dated, locale)}`;
}
