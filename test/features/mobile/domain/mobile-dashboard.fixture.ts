import type { MobilePatch } from '@/features/mobile/domain/mobile-dashboard-input.utils';
import {
  allCards,
  cleanMobileDashboard,
  type MobileCard,
  type MobileDashboard,
  type MobileSummary,
} from '@/features/mobile/domain/mobile-dashboard.model';

/** A dashboard the way the server returns it: one empty tab named after it, revision 1. `overrides` replace fields as they are (not cleaned). */
export function makeMobileDashboard(overrides: Partial<MobileDashboard> = {}): MobileDashboard {
  const base = cleanMobileDashboard({
    id: 1,
    name: 'Home',
    rev: 1,
    sort: 1,
    createdAt: 1000,
    updatedAt: 1000,
  });
  return { ...base, ...overrides };
}

/** A dashboard whose first tab holds `cards`. */
export function makeMobileDashboardWith(
  cards: MobileCard[],
  overrides: Partial<MobileDashboard> = {},
): MobileDashboard {
  const dashboard = makeMobileDashboard(overrides);
  const [first, ...rest] = dashboard.tabs;
  return { ...dashboard, tabs: [{ ...first, cards }, ...rest] };
}

/** The list row of a dashboard. */
export function summaryOf(d: MobileDashboard): MobileSummary {
  return {
    id: d.id,
    name: d.name,
    icon: d.icon,
    sort: d.sort,
    rev: d.rev,
    updatedAt: d.updatedAt,
    cards: allCards(d).length,
  };
}

/** A save patch as a dashboard change: `look: null` (remove the look) becomes an absent look, like the repository does. */
export function patchAsChange(patch: MobilePatch): Partial<MobileDashboard> {
  const { look, ...rest } = patch;
  return look === null ? { ...rest, look: undefined } : { ...rest, ...(look ? { look } : {}) };
}
