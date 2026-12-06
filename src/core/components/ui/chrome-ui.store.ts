import { create } from 'zustand';

/**
 * The Tools sheet (the mode bar's Tools button; a popover on the regular layout), the Scene popover (the strip's Scene button: sky, time, weather, season, surroundings, cut-away, compass; a sheet on the
 * compact layouts), the "house now" card (the strip's numbers, opened) and the plan switcher sheet (the strip's plan chip).
 */
export const useChromeUi = create<{
  tools: boolean;
  scene: boolean;
  house: boolean;
  plans: boolean;
  setTools: (on: boolean) => void;
  setScene: (on: boolean) => void;
  setHouse: (on: boolean) => void;
  setPlans: (on: boolean) => void;
}>((set) => ({
  tools: false,
  scene: false,
  house: false,
  plans: false,
  setTools: (tools) => set({ tools }),
  setScene: (scene) => set({ scene }),
  setHouse: (house) => set({ house }),
  setPlans: (plans) => set({ plans }),
}));
