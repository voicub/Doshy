import type { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import {
  canGoNext,
  isCurrent,
  periodLabel,
  STATS_UNITS,
  zoomTarget,
  type StatsPeriod,
  type StatsUnit,
} from '@/features/lovelace/domain/lovelace-energy-stats-period.utils';
import { esc } from '@/features/lovelace/domain/lovelace-html.utils';
import type { StatsFeed } from '@/features/lovelace/presentation/energy-stats.runtime';

// The header every energy statistics card shares: title, the Day / Week / Month / Year switch and the row with previous, the period's name, next, Today and Back (after zooming
// into a bar). `data-es="..."` marks what is clickable; `bindStatsControls` wires one listener for all of it and `runStatsAction` applies it to the feed.

const UNIT_LABEL: Record<StatsUnit, string> = {
  day: 'Day',
  week: 'Week',
  month: 'Month',
  year: 'Year',
};
const CHEVRON_LEFT =
  '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHEVRON_RIGHT =
  '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** The units a card offers: the configured list in the fixed order Day, Week, Month, Year; all of them when the list is empty or nonsense. */
export function offeredUnits(list: unknown): StatsUnit[] {
  const wanted = Array.isArray(list) ? STATS_UNITS.filter((u) => list.includes(u)) : [];
  return wanted.length ? wanted : [...STATS_UNITS];
}

export type HeaderInput = {
  period: StatsPeriod;
  trail: readonly StatsPeriod[];
  units: readonly StatsUnit[];
  now: number;
  locale?: string;
};

/** The unit switch (Day Week Month Year). */
export function unitSwitchHtml(ctx: CardContext, h: HeaderInput): string {
  if (h.units.length < 2 || !ctx.visible('period')) return '';
  const shown = h.trail.length ? h.trail[0].unit : h.period.unit;
  const buttons = h.units
    .map(
      (u) =>
        `<button type="button" role="tab" class="es-seg-b${u === shown ? ' on' : ''}" aria-selected="${u === shown}" data-es="unit:${u}">${UNIT_LABEL[u]}</button>`,
    )
    .join('');
  return `<div ${ctx.at('period', 'es-seg')} role="tablist" aria-label="Period">${buttons}</div>`;
}

/** The row to step through time: previous, name of the period, next, Today, Back. `extra` is put at the right end (a chip). */
export function navRowHtml(ctx: CardContext, h: HeaderInput, extra = ''): string {
  if (!ctx.visible('period')) return extra ? `<div class="es-nav">${extra}</div>` : '';
  const current = isCurrent(h.period, h.now);
  const next = canGoNext(h.period, h.now);
  const label = esc(periodLabel(h.period, h.now, h.locale));
  const back = h.trail.length
    ? `<button type="button" class="dc-btn es-back" data-es="back" aria-label="Back to ${esc(periodLabel(h.trail[h.trail.length - 1], h.now, h.locale))}">Back</button>`
    : '';
  const today =
    !current && !h.trail.length
      ? '<button type="button" class="dc-btn es-today" data-es="today">Today</button>'
      : '';
  return (
    `<div class="es-nav">` +
    `<button type="button" class="dc-btn es-arrow" data-es="prev" aria-label="Previous period">${CHEVRON_LEFT}</button>` +
    `<div ${ctx.at('period', 'es-plabel dc-ellipsis')} aria-live="polite">${label}</div>` +
    `<button type="button" class="dc-btn es-arrow" data-es="next" aria-label="Next period"${next ? '' : ' disabled'}>${CHEVRON_RIGHT}</button>` +
    `${today}${back}<span class="dc-grow"></span>${extra}</div>`
  );
}

/** Applies a clicked `data-es` action to the feed. Returns false for actions that are not navigation. */
export function runStatsAction(feed: StatsFeed, action: string, now = Date.now()): boolean {
  if (action.startsWith('unit:')) {
    const unit = STATS_UNITS.find((u) => u === action.slice(5));
    if (unit) feed.setUnit(unit);
    return !!unit;
  }
  if (action === 'prev') feed.step(-1);
  else if (action === 'next') {
    if (canGoNext(feed.period, now)) feed.step(1);
  } else if (action === 'today') feed.today();
  else if (action === 'back') feed.back();
  else if (action.startsWith('zoom:')) {
    const i = Number(action.slice(5));
    const target = zoomTarget(feed.period.unit, { start: i, end: i });
    if (target && Number.isFinite(i)) feed.zoomTo(target);
  } else return false;
  return true;
}

/** One click and keyboard listener for every `[data-es]` element of a card body (attach once, in the constructor). */
export function bindStatsControls(
  root: HTMLElement,
  onAction: (action: string, el: HTMLElement, e: Event) => void,
): void {
  const find = (e: Event): HTMLElement | null =>
    (e.target as Element | null)?.closest<HTMLElement>('[data-es]') ?? null;
  root.addEventListener('click', (e) => {
    const el = find(e);
    if (el && !el.hasAttribute('disabled')) onAction(el.dataset.es ?? '', el, e);
  });
  root.addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key !== 'Enter' && (e as KeyboardEvent).key !== ' ') return;
    const el = find(e);
    if (!el || el.tagName === 'BUTTON') return; // a real button already clicks on Enter and Space
    e.preventDefault();
    onAction(el.dataset.es ?? '', el, e);
  });
}
