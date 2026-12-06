import { create } from 'zustand';

/** One line a tool says after it ran (a plan file that would not open). The mode bar shows it above itself for a few seconds, as the old dock did. */
export const useToolMessage = create<{
  text: string | null;
  say: (text: string | null) => void;
}>((set) => ({ text: null, say: (text) => set({ text }) }));
