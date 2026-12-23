import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import type { Period } from '@/features/lovelace/domain/lovelace-series.utils';
import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import { cx } from '@/features/lovelace/domain/lovelace-html.utils';

// The HTML parts of the chart card around the plot: the period chips, the legend that toggles series, the notes. Escaped strings; the card listens to their clicks.

export type LegendItem = {
  key: string;
  label: string;
  color: string;
  bar: boolean;
  /** the latest value, already worded with its unit */ value: string;
  off: boolean;
};

const SHORT: Record<Period, string> = {
  hour: '1h',
  day: '24h',
  week: '7d',
  month: '30d',
  year: '1y',
};
const LONG: Record<Period, string> = {
  hour: 'Last hour',
  day: 'Last 24 hours',
  week: 'Last 7 days',
  month: 'Last 30 days',
  year: 'Last 365 days',
};

/** The period chips (and a reset chip while zoomed). */
export function periodsHtml(
  ctx: CardContext,
  periods: readonly Period[],
  selected: Period,
  zoomed: boolean,
): string {
  if (!ctx.visible('period')) return '';
  const chips = periods.map(
    (p) =>
      `<button type="button" ${ctx.at('period', cx('dc-chip', 'ch-chip', p === selected && 'on'))} data-period="${p}" aria-pressed="${p === selected}" aria-label="${LONG[p]}" title="${LONG[p]}">${SHORT[p]}</button>`,
  );
  if (zoomed)
    chips.push(
      `<button type="button" ${ctx.at('period', 'dc-chip ch-chip ch-reset')} data-zoom="reset" aria-label="Reset zoom">Reset zoom</button>`,
    );
  return chips.length > 1 || zoomed
    ? `<div class="ch-periods" role="group" aria-label="Period">${chips.join('')}</div>`
    : '';
}

/** The legend: a swatch, the name and the latest value of each series; a click hides or shows the series. */
export function legendHtml(ctx: CardContext, items: readonly LegendItem[]): string {
  if (!items.length || !ctx.visible('legend')) return '';
  const rows = items.map(
    (i) =>
      `<button type="button" class="${cx('ch-lg', i.off && 'off')}" data-ser="${esc(i.key)}" aria-pressed="${!i.off}" title="${esc(i.off ? `Show ${i.label}` : `Hide ${i.label}`)}"><i class="${cx('ch-sw', i.bar && 'bar')}" style="background:${esc(i.color)}"></i><span class="ch-lg-name">${esc(i.label)}</span>${i.value ? `<span class="ch-lg-val">${esc(i.value)}</span>` : ''}</button>`,
  );
  return `<div ${ctx.at('legend', 'ch-legend')} role="group" aria-label="Series">${rows.join('')}</div>`;
}

export const notesHtml = (notes: readonly string[]): string =>
  notes.length
    ? `<div class="ch-notes">${notes.map((n) => `<div>${esc(n)}</div>`).join('')}</div>`
    : '';

/** The legend and the notes in one box: in a card of fixed height the box scrolls instead of clipping, while the plot keeps its minimum. */
export const footHtml = (legend: string, notes: string): string =>
  legend || notes ? `<div class="ch-foot">${legend}${notes}</div>` : '';

export type NoteRow = { label: string; empty: boolean; statistics: boolean };

/** What to tell about series without data: no statistics (the sensor needs a state_class) or no history. When every series is empty the plot says so itself. */
export function dataNotes(rows: readonly NoteRow[]): string[] {
  const out = rows
    .filter((r) => r.empty)
    .map((r) =>
      r.statistics
        ? `${r.label}: no long-term statistics (the sensor needs a state_class). Try source: history.`
        : `${r.label}: no history in this period.`,
    );
  return out.length === rows.length ? [] : out;
}

export type HeadOptions = {
  title: string;
  hasIcon: boolean;
  /** the chips to show, or null for none */ periods: readonly Period[] | null;
  period: Period;
  zoomed: boolean;
};

/** The heading row: the icon, the title and the period chips (a lone reset chip while zoomed with no chips). */
export function headHtml(ctx: CardContext, o: HeadOptions): string {
  const icon = o.hasIcon ? ctx.icon('icon', undefined, 'mdi:chart-areaspline') : '';
  const title = o.title ? `<div ${ctx.at('title', 'dc-title')}>${o.title}</div>` : '';
  const chips = periodsHtml(ctx, o.periods ?? [], o.period, o.zoomed);
  return icon || title || chips ? `<div class="dc-head ch-head">${icon}${title}${chips}</div>` : '';
}
