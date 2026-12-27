import { create } from 'zustand';

type FitUi = { open: boolean; show: () => void; close: () => void };

/** Whether the Fit to budget dialog is open (the budget meter's button and the Optimise my home tool open it; the shell's host shows it). */
export const useModelFitUi = create<FitUi>()((set) => ({
  open: false,
  show: () => set({ open: true }),
  close: () => set({ open: false }),
}));
