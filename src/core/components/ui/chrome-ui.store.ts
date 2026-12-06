import { create } from 'zustand';

/** What the Tools sheet shows: the searchable grid of tools, or the Scene and sky controls (compact layout). */
export type ToolsView = 'grid' | 'scene';

/** The Tools sheet (the mode bar's Tools button; a popover on the regular layout), the compact "house now" card (the strip's numbers, opened) and the plan switcher sheet (the strip's plan chip). */
export const useChromeUi = create<{
  tools: boolean;
  toolsView: ToolsView;
  house: boolean;
  plans: boolean;
  setTools: (on: boolean, view?: ToolsView) => void;
  setHouse: (on: boolean) => void;
  setPlans: (on: boolean) => void;
}>((set) => ({
  tools: false,
  toolsView: 'grid',
  house: false,
  plans: false,
  setTools: (tools, toolsView = 'grid') => set({ tools, toolsView }),
  setHouse: (house) => set({ house }),
  setPlans: (plans) => set({ plans }),
}));
