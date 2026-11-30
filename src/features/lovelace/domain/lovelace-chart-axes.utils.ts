import { timeLabel } from '@/features/lovelace/domain/lovelace-chart-math.utils';
import { compactNumber, formatNumber } from '@/features/lovelace/domain/lovelace-format.utils';

// Axes of the chart card: the value range of an axis from its data and the person's limits, tick values and their text, time ticks with a label that suits the span. Pure.

export type DomainInput = {
  lo: number;
  hi: number;
  /** keep 0 inside the range (bars, stacks) */ zero?: boolean;
  min?: number;
  max?: number;
  /** about this many ticks, for the nice range */ count?: number;
};

/** 1, 2, 5 or 10 times a power of ten that gives about `count` steps over `span` (the rule of the shared niceTicks). */
export function niceStep(span: number, count: number): number {
  if (!(span > 0) || !Number.isFinite(span)) return 0;
  const raw = span / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
}

export type AxisRange = { domain: [number, number]; ticks: number[]; step: number };

/**
 * The range of an axis and its ticks: the data's with a little room, widened to whole steps (and to 0 when asked), then the person's `min` and `max` win (a limit that would flip the
 * range is ignored). The ticks are the multiples of the step inside the range, so the range always ends on a tick unless the person cut it.
 */
export function axisRange(i: DomainInput): AxisRange {
  const hasData = Number.isFinite(i.lo) && Number.isFinite(i.hi);
  let lo = hasData ? (i.zero ? Math.min(0, i.lo) : i.lo) : 0;
  let hi = hasData ? (i.zero ? Math.max(0, i.hi) : i.hi) : 1;
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  const pad = (hi - lo) * 0.05;
  const from = i.zero && lo === 0 ? 0 : lo - pad;
  const to = i.zero && hi === 0 ? 0 : hi + pad;
  const step = niceStep(to - from, i.count ?? 5);
  const clean = (v: number): number => +v.toFixed(12);
  const nice: [number, number] =
    step > 0
      ? [clean(Math.floor(from / step + 1e-9) * step), clean(Math.ceil(to / step - 1e-9) * step)]
      : [from, to];
  let [a, b] = nice;
  if (typeof i.min === 'number' && Number.isFinite(i.min)) a = i.min;
  if (typeof i.max === 'number' && Number.isFinite(i.max)) b = i.max;
  const domain: [number, number] = b > a ? [a, b] : nice;
  const ticks: number[] = [];
  if (step > 0)
    for (let k = Math.ceil(domain[0] / step - 1e-9); k <= Math.floor(domain[1] / step + 1e-9); k++)
      ticks.push(clean(k * step));
  return { domain, ticks: ticks.length ? ticks : [...domain], step };
}

/** How many ticks fit an axis `px` long (one per ~44 px, between 3 and 8). */
export const tickCount = (px: number): number => Math.max(3, Math.min(8, Math.round(px / 44)));

const decimalsOfStep = (step: number): number =>
  step > 0 ? Math.min(4, Math.max(0, -Math.floor(Math.log10(step) + 1e-9))) : 0;

/** Text for the tick values: the same decimals on every tick (the step decides), `decimals` from the config wins, big values go compact (12k). */
export function tickLabels(ticks: readonly number[], decimals?: number, locale?: string): string[] {
  if (!ticks.length) return [];
  const big = Math.max(...ticks.map(Math.abs)) >= 10_000;
  const step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : 1;
  const d = decimals ?? decimalsOfStep(step);
  return ticks.map((v) =>
    decimals === undefined && big ? compactNumber(v) : formatNumber(v, d, locale),
  );
}

const DAY = 86_400_000;

/** A time tick label: clock times inside two days, weekday and day inside two weeks, then dates (the shared `timeLabel`). */
export function xTickLabel(t: number, spanMs: number, locale?: string): string {
  if (spanMs > 2 * DAY && spanMs <= 15 * DAY) {
    try {
      return new Date(t).toLocaleDateString(locale, { weekday: 'short', day: 'numeric' });
    } catch {
      return timeLabel(t, spanMs, locale);
    }
  }
  return timeLabel(t, spanMs, locale);
}

/** The full time of a hovered point for the tooltip: with seconds never, with the date when the span is longer than a day. */
export function fullTimeLabel(t: number, spanMs: number, locale?: string): string {
  const d = new Date(t);
  try {
    const time = d.toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    if (spanMs <= DAY) return time;
    const date = d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
    return spanMs > 120 * DAY
      ? d.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })
      : `${date}, ${time}`;
  } catch {
    return d.toISOString();
  }
}

/** The widest label in px, from a character count and the font size (a plain estimate: labels are digits, so about 0.58 em each). */
export const textWidth = (labels: readonly string[], fontPx: number): number =>
  Math.ceil(Math.max(0, ...labels.map((l) => l.length)) * fontPx * 0.6);
