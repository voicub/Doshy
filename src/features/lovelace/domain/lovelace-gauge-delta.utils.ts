import { formatNumber } from '@/features/lovelace/domain/lovelace-format.utils';
import {
  deltaOf,
  percentChange,
  trendOf,
  type Direction,
} from '@/features/lovelace/domain/lovelace-gauge-trend.utils';

// The "change" line of a stat tile: arrow direction, the text (`+3.2`, `-12%`, both), and whether the change is good, bad or neutral for the person. Pure.

export type DeltaFormat = 'value' | 'percent' | 'both';
export type Tone = 'good' | 'bad' | 'neutral';
export type DeltaView = {
  direction: Direction;
  text: string;
  tone: Tone;
  delta: number;
  percent: number | null;
};

/** A number with an explicit sign: `+3.2`, `-1.5`, `0`. */
export function signed(v: number, decimals?: number, locale?: string): string {
  const text = formatNumber(Math.abs(v), decimals, locale);
  if (text === '0' || v === 0) return '0';
  return `${v > 0 ? '+' : '-'}${text}`;
}

/** Is this direction good, bad or neutral when `rise` says what a rise means. Flat is always neutral. */
export const toneOf = (direction: Direction, rise: 'good' | 'bad' | 'neutral'): Tone => {
  if (direction === 'flat' || rise === 'neutral') return 'neutral';
  return (direction === 'up') === (rise === 'good') ? 'good' : 'bad';
};

export type DeltaOptions = {
  format?: DeltaFormat;
  rise?: 'good' | 'bad' | 'neutral';
  decimals?: number;
  locale?: string;
  unit?: string;
};

/** The change from `prev` to `cur`, or null when either is missing. A change under a thousandth of the earlier value counts as flat. */
export function describeDelta(
  cur: number | null,
  prev: number | null,
  o: DeltaOptions = {},
): DeltaView | null {
  const delta = deltaOf(cur, prev);
  if (delta === null || prev === null) return null;
  const percent = percentChange(cur, prev);
  const direction = trendOf(delta, Math.abs(prev) * 0.001);
  const format = o.format ?? 'percent';
  const valueText = `${signed(delta, o.decimals, o.locale)}${o.unit ? ` ${o.unit}` : ''}`;
  const percentText = percent === null ? '' : `${signed(percent, 1, o.locale)}%`;
  const text =
    format === 'value' || percent === null
      ? valueText
      : format === 'percent'
        ? percentText
        : `${valueText} (${percentText})`;
  return { direction, text, tone: toneOf(direction, o.rise ?? 'neutral'), delta, percent };
}
