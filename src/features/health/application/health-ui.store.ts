import { create } from 'zustand';

type HealthUi = {
  /** The Health panel is open. */
  open: boolean;
  /** The person whose section opens first (a person's chip or marker), or null. */
  focus: string | null;
  show: (focus?: string | null) => void;
  close: () => void;
};

/** Whether the Health panel is open (a modal sheet like the People sheet), and for whom. */
export const useHealthUi = create<HealthUi>()((set) => ({
  open: false,
  focus: null,
  show: (focus = null) => set({ open: true, focus }),
  close: () => set({ open: false, focus: null }),
}));
