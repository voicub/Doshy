'use client';
import { useCallback, useState } from 'react';
import { pickTab } from '@/features/mobile/domain/mobile-layout.utils';

type Ids = readonly { id: string }[];

/** The tab remembered on this device for dashboard `id`. Storage can be blocked (private mode): then nothing is remembered. */
const storeKey = (id: number) => `doshy.mobile.tab.${id}`;
const recall = (id: number): string | null => {
  try {
    return localStorage.getItem(storeKey(id));
  } catch {
    return null;
  }
};
const remember = (id: number, tab: string) => {
  try {
    localStorage.setItem(storeKey(id), tab);
  } catch {
    /* not remembered */
  }
};

type Options = {
  /** the viewer page: reads `?tab=`, remembers the choice per dashboard on this device and keeps the address in step. Off for the preview and embedded dashboards. */
  persist: boolean;
  /** a controlled tab (the configurator's selection); the hook then only reports changes */
  tab?: string;
  onTab?: (id: string) => void;
};

/**
 * Which tab of a dashboard is open. First visit: `?tab=<id>` (a deep link), else the one used last on this device, else the first. `dir` says which way the page
 * moved last (1 = to the right) so the new tab can slide in from that side.
 */
export function useActiveTab(
  dashboardId: number | undefined,
  tabs: Ids,
  { persist, tab, onTab }: Options,
) {
  const [own, setOwn] = useState<{ id: string; dir: -1 | 0 | 1 }>(() => ({
    id:
      persist && dashboardId
        ? pickTab(tabs, new URLSearchParams(location.search).get('tab'), recall(dashboardId))
        : (tabs[0]?.id ?? ''),
    dir: 0,
  }));
  const active = pickTab(tabs, tab ?? own.id, null);

  const select = useCallback(
    (next: string) => {
      if (next === active || !tabs.some((t) => t.id === next)) return;
      const dir =
        tabs.findIndex((t) => t.id === next) > tabs.findIndex((t) => t.id === active) ? 1 : -1;
      setOwn({ id: next, dir });
      onTab?.(next);
      if (!persist || !dashboardId) return;
      remember(dashboardId, next);
      const q = new URLSearchParams(location.search);
      q.set('tab', next);
      history.replaceState(history.state, '', `${location.pathname}?${q}${location.hash}`);
    },
    [active, tabs, onTab, persist, dashboardId],
  );

  return { active, dir: own.dir, select };
}
