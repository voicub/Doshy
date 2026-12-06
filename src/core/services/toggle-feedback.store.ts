import { create } from 'zustand';

type Failure = { ids: string[]; text: string; at: number };

/** The last toggle (a light, a switch) that did not reach Home Assistant, for a notice to show. `text` is the sentence ("Could not reach Home Assistant. Tried 1 light."). */
export const useToggleFeedback = create<{
  failure: Failure | null;
  report: (ids: string[], text: string) => void;
  clear: () => void;
}>((set) => ({
  failure: null,
  report: (ids, text) => set({ failure: { ids, text, at: Date.now() } }),
  clear: () => set({ failure: null }),
}));
