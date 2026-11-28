// Viewer-side layout decisions of a mobile dashboard (docs/mobile.md "Tabs and layout"): which tab is open, which tabs share a wide screen, what a finger
// drag means, when the kiosk goes idle, and the guard that keeps an Embed card from showing a dashboard inside itself. Pure: no React, no browser.

import { cssVarsOf, type MobileDensity, type MobileStyle } from './mobile-dashboard.model';

type HasId = { id: string };

/** A screen at least this wide shows `layout: "split"` as columns; anything narrower falls back to tabs. */
export const SPLIT_MIN_WIDTH = 1000;
/** Most tabs side by side. */
export const SPLIT_MAX = 3;

/** The tab to open: the address (`?tab=`) first, then the one remembered on this device, then the first. Ids that no longer exist are skipped. */
export function pickTab(
  tabs: readonly HasId[],
  fromAddress: string | null,
  remembered: string | null,
): string {
  for (const want of [fromAddress, remembered])
    if (want && tabs.some((t) => t.id === want)) return want;
  return tabs[0]?.id ?? '';
}

/** Columns the split layout uses at this width: 1 means plain tabs. */
export function splitColumns(layout: 'tabs' | 'split', width: number, tabCount: number): number {
  if (layout !== 'split' || width < SPLIT_MIN_WIDTH) return 1;
  return Math.max(1, Math.min(SPLIT_MAX, tabCount));
}

/** The tabs shown side by side: `columns` neighbours starting at the active tab (pulled back so the last columns stay full). */
export function splitWindow<T extends HasId>(
  tabs: readonly T[],
  activeId: string,
  columns: number,
): T[] {
  if (columns <= 1) return tabs.filter((t) => t.id === activeId).slice(0, 1);
  const at = Math.max(
    0,
    tabs.findIndex((t) => t.id === activeId),
  );
  const start = Math.min(at, Math.max(0, tabs.length - columns));
  return tabs.slice(start, start + columns);
}

/** The neighbour of tab `id` (-1 = left, 1 = right), or null at an end. */
export function neighbour(tabs: readonly HasId[], id: string, step: -1 | 1): string | null {
  const at = tabs.findIndex((t) => t.id === id);
  return at < 0 ? null : (tabs[at + step]?.id ?? null);
}

/** Pixels a finger must travel before the gesture is read at all, and how much more sideways than up-and-down it must be to be a swipe. */
export const SWIPE_SLOP = 10;
const SWIPE_AXIS_RATIO = 1.4;
const SWIPE_DISTANCE = 56;
const SWIPE_SPEED = 0.45; // px per ms

export type Axis = 'x' | 'y' | null;
/** Which way a drag is going once it has moved past the slop; null = not decided yet. A vertical drag is the page scrolling and is never taken over. */
export function lockAxis(dx: number, dy: number): Axis {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < SWIPE_SLOP) return null;
  return ax > ay * SWIPE_AXIS_RATIO ? 'x' : 'y';
}

/** A finished sideways drag: far enough or fast enough turns the page. dx < 0 (finger moved left) goes to the next tab. */
export function swipeStep(dx: number, ms: number): -1 | 0 | 1 {
  const fast = Math.abs(dx) / Math.max(ms, 1) > SWIPE_SPEED && Math.abs(dx) > SWIPE_SLOP * 2;
  if (Math.abs(dx) < SWIPE_DISTANCE && !fast) return 0;
  return dx < 0 ? 1 : -1;
}

/** The kiosk idle screen shows after `minutes` without a touch; 0 or less = never. */
export function kioskIdle(lastActiveMs: number, nowMs: number, minutes: number): boolean {
  return minutes > 0 && nowMs - lastActiveMs >= minutes * 60_000;
}

/** `?kiosk=1` turns the wall display mode on; `idle=<minutes>` (1 to 120, default 5) says when its glance screen appears. */
export function parseKiosk(search: string): { kiosk: boolean; idle: number } {
  const q = new URLSearchParams(search);
  const n = Number(q.get('idle'));
  return { kiosk: q.get('kiosk') === '1', idle: Number.isInteger(n) && n >= 1 && n <= 120 ? n : 5 };
}

/** Compact density tightens whatever spacing the style chose by this much (the old compact look was 6 px gaps and 8 px padding against 10 and 12). */
const COMPACT_K = 0.65;

/** The style as CSS custom properties for a dashboard root; `compact` density pulls the gap and the card padding in. */
export function styleVars(style: MobileStyle, density: MobileDensity): Record<string, string> {
  const vars = cssVarsOf(style);
  if (density !== 'compact') return vars;
  return {
    ...vars,
    '--mv-gap': `${Math.round(style.gap * COMPACT_K)}px`,
    '--mv-pad': `${Math.round(style.cardPad * COMPACT_K)}px`,
  };
}
