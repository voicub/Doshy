import { create } from 'zustand';

const LEAVE_MS = 700; // the pointer may cross the gap between the desk and its tip

type DeskUi = {
  /** The desk whose tip (height, Sit and Stand) is open: hovered, or tapped on a touch screen. */
  open: string | null;
  enter: (id: string) => void;
  leave: (id: string) => void;
  toggle: (id: string) => void;
  close: () => void;
};

let timer: number | undefined;

/** Which desk's tip is open in the Live view. One at a time; leaving waits a moment so the pointer can reach the tip. */
export const useDeskUi = create<DeskUi>((set, get) => ({
  open: null,
  enter: (id) => {
    clearTimeout(timer);
    set({ open: id });
  },
  leave: (id) => {
    clearTimeout(timer);
    timer = window.setTimeout(() => get().open === id && set({ open: null }), LEAVE_MS);
  },
  toggle: (id) => {
    clearTimeout(timer);
    set((s) => ({ open: s.open === id ? null : id }));
  },
  close: () => {
    clearTimeout(timer);
    set({ open: null });
  },
}));
