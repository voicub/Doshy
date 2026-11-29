import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import type { MobileCard, MobileDashboard } from '@/features/mobile/domain/mobile-dashboard.model';
import { pickTab } from '@/features/mobile/domain/mobile-layout.utils';

/** One card of the viewer as the edit mode sees it: its element in the live page, its place in its tab and the grid it is drawn in. */
export type EditCard = {
  card: MobileCard;
  el: HTMLElement;
  grid: HTMLElement;
  tabId: string;
  index: number;
  count: number;
};
/** A grid of the viewer with the tab it shows (the "+" tile goes at its end). */
export type EditGrid = { el: HTMLElement; tabId: string };
export type EditScan = { cards: EditCard[]; grids: EditGrid[]; activeTab: string };

const EMPTY: EditScan = { cards: [], grids: [], activeTab: '' };
const GRID_CARDS = '.mv-grid > .mv-card';

/** The tab the viewer shows when no card says so: the `?tab=` address, else the tab remembered on this device, else the first (see use-active-tab.ts). */
function shownTab(d: Pick<MobileDashboard, 'id' | 'tabs'>): string {
  let remembered: string | null = null;
  try {
    remembered = localStorage.getItem(`doshy.mobile.tab.${d.id}`);
  } catch {
    /* storage blocked */
  }
  return pickTab(d.tabs, new URLSearchParams(location.search).get('tab'), remembered);
}

/**
 * Finds the cards of the draft `d` in the live page. A card element names its card with `data-card-id`; one without (an older viewer) is matched by its place
 * in the first grid, which belongs to the tab the viewer shows. Grids of embedded dashboards inside a card are not ours and are skipped.
 */
export function locateCards(root: ParentNode, d: Pick<MobileDashboard, 'id' | 'tabs'>): EditScan {
  const byId = new Map<string, { card: MobileCard; tabId: string }>();
  for (const t of d.tabs) for (const card of t.cards) byId.set(card.id, { card, tabId: t.id });
  const shown = shownTab(d);
  const groups = new Map<HTMLElement, HTMLElement[]>();
  for (const el of root.querySelectorAll<HTMLElement>(GRID_CARDS)) {
    const grid = el.parentElement;
    if (!grid || grid.closest('.mv-card')) continue;
    groups.set(grid, [...(groups.get(grid) ?? []), el]);
  }
  const cards: EditCard[] = [];
  const grids: EditGrid[] = [];
  let first = true;
  for (const [grid, els] of groups) {
    const named = els.every((el) => el.dataset.cardId !== undefined);
    const tab = d.tabs.find((t) => t.id === shown);
    const found = els.map((el, i) =>
      named
        ? byId.get(el.dataset.cardId ?? '')
        : tab?.cards[i] && { card: tab.cards[i], tabId: tab.id },
    );
    if (!named && !first) continue;
    first = false;
    const there = found.flatMap((f, i) => (f ? [{ f, el: els[i]!, i }] : []));
    const tabId = there[0]?.f.tabId;
    if (tabId === undefined) continue;
    grids.push({ el: grid, tabId });
    for (const { f, el, i } of there)
      cards.push({ card: f.card, el, grid, tabId: f.tabId, index: i, count: els.length });
  }
  return { cards, grids, activeTab: grids[0]?.tabId ?? shown };
}

const same = (a: EditScan, b: EditScan) =>
  a.activeTab === b.activeTab &&
  a.grids.length === b.grids.length &&
  a.grids.every((g, i) => g.el === b.grids[i]!.el && g.tabId === b.grids[i]!.tabId) &&
  a.cards.length === b.cards.length &&
  a.cards.every((c, i) => {
    const o = b.cards[i]!;
    return c.el === o.el && c.card === o.card && c.index === o.index && c.count === o.count;
  });

/**
 * The cards of the open tab in the live page, kept up to date: re-read after every change of the draft and whenever the page's scroller adds or removes
 * elements (a tab switch, a swipe). Nothing is re-rendered when the answer is the same.
 */
export function useEditCards(d: MobileDashboard | null): EditScan {
  const [scan, setScan] = useState<EditScan>(EMPTY);
  const read = useCallback(() => {
    const root = document.querySelector('.mv-app');
    const next = root && d ? locateCards(root, d) : EMPTY;
    setScan((prev) => (same(prev, next) ? prev : next));
  }, [d]);
  useLayoutEffect(read, [read]);
  useEffect(() => {
    const root = document.querySelector('.mv-scroll');
    if (!root) return;
    let frame = 0;
    const watcher = new MutationObserver(() => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        read();
      });
    });
    watcher.observe(root, { childList: true, subtree: true });
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [read]);
  return scan;
}
