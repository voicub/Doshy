'use client';
import { create } from 'zustand';

export type TwinTab = 'health' | 'sync';

/** Opens the twin panel (from the chip, the Tools sheet, the palette): `n` re-keys it so asking again starts it fresh; `open` tells the tool whether it is showing. */
export const useTwinUi = create<{
  n: number;
  open: boolean;
  tab: TwinTab;
  show: (tab?: TwinTab) => void;
}>((set) => ({
  n: 0,
  open: false,
  tab: 'health',
  show: (tab = 'health') => set((s) => ({ n: s.n + 1, tab })),
}));
