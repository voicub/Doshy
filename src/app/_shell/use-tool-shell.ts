'use client';
import type { Dispatch, SetStateAction } from 'react';
import { useChromeUi } from '@/core/components/ui/chrome-ui.store';
import { useStore } from '@/features/plans/application/plans.store';
import type { ShellPanel, ToolShell } from '@/features/tools/application/tool.model';
import type { LeftPanel } from './use-left-panel';

/** What the dashboard holds for the panels its tools open: the left panels, the catalog, the statistics slide-over, the palette and the shortcuts. */
export type ShellState = {
  lp: LeftPanel;
  catalog: boolean;
  setCatalog: Dispatch<SetStateAction<boolean>>;
  stats: boolean;
  setStats: Dispatch<SetStateAction<boolean>>;
  palette: boolean;
  setPalette: Dispatch<SetStateAction<boolean>>;
  help: boolean;
  setHelp: Dispatch<SetStateAction<boolean>>;
  /** The Tools sheet is on its Scene and sky view. */
  scene: boolean;
};

const IS_OPEN: Record<ShellPanel, (s: ShellState) => boolean> = {
  browser: (s) => !!s.lp.browser,
  areas: () => false,
  climate: (s) => !!s.lp.climate,
  plex: (s) => !!s.lp.plex,
  stats: (s) => s.stats,
  scenes: (s) => !!s.lp.scenes,
  plans: (s) => !!s.lp.plans,
  data: (s) => !!s.lp.data,
  graphics: (s) => !!s.lp.graphics,
  building: (s) => !!s.lp.building,
  site: (s) => !!s.lp.site,
  daylight: (s) => !!s.lp.daylight,
  trace: (s) => !!s.lp.trace,
  newplan: (s) => !!s.lp.newPlan,
  catalog: (s) => s.catalog,
  select: () => false,
  scene: (s) => s.scene,
  palette: (s) => s.palette,
  help: (s) => s.help,
};

const openCatalog = (s: ShellState) => {
  s.lp.setLeft(null);
  s.setCatalog(true);
};

/** Open (never closes): the command palette, a pin whose panel is not open. */
const OPEN: Record<ShellPanel, (s: ShellState) => void> = {
  browser: (s) => s.lp.openBrowser(),
  areas: (s) => s.lp.onAreas(),
  climate: (s) => s.lp.openClimate(),
  plex: (s) => s.lp.openPlex(),
  stats: (s) => s.setStats(true),
  scenes: (s) => s.lp.openScenes(),
  plans: (s) => s.lp.openPlans(),
  data: (s) => s.lp.openData(),
  graphics: (s) => s.lp.openGraphics(),
  building: (s) => s.lp.openBuilding(),
  site: (s) => s.lp.openSite(),
  daylight: (s) => s.lp.openDaylight(),
  trace: (s) => s.lp.openTrace(),
  newplan: (s) => s.lp.toggleNewPlan(),
  catalog: openCatalog,
  select: (s) => {
    useStore.getState().setTool('select');
    s.setCatalog(false);
  },
  scene: () => useChromeUi.getState().setTools(true, 'scene'),
  palette: (s) => s.setPalette(true),
  help: (s) => s.setHelp(true),
};

/** The panels that close again when asked twice; every other panel just opens. */
const TOGGLE: Partial<Record<ShellPanel, (s: ShellState) => void>> = {
  browser: (s) => s.lp.toggleBrowser(),
  climate: (s) => s.lp.toggleClimate(),
  plex: (s) => s.lp.togglePlex(),
  stats: (s) => s.setStats((v) => !v),
  scenes: (s) => s.lp.toggleScenes(),
  plans: (s) => s.lp.togglePlans(),
  data: (s) => s.lp.toggleData(),
  graphics: (s) => s.lp.toggleGraphics(),
  building: (s) => s.lp.toggleBuilding(),
  site: (s) => s.lp.toggleSite(),
  daylight: (s) => s.lp.toggleDaylight(),
  trace: (s) => s.lp.toggleTrace(),
  catalog: (s) => (s.catalog ? s.setCatalog(false) : openCatalog(s)),
  scene: (s) => useChromeUi.getState().setTools(true, s.scene ? 'grid' : 'scene'),
  help: (s) => s.setHelp((v) => !v),
};

/** The shell's side of the tool registry: whether each panel the dashboard owns is open, and how to open or toggle it. */
export function toolShellOf(state: ShellState): ToolShell {
  return {
    isOpen: (p) => IS_OPEN[p](state),
    open: (p) => OPEN[p](state),
    toggle: (p) => (TOGGLE[p] ?? OPEN[p])(state),
  };
}
