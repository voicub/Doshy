import { create } from 'zustand';

/** Whether the "Who is where" sheet is open (a modal, like the People sheet). */
export const useOccupancyUi = create<{ open: boolean; setOpen: (open: boolean) => void }>()(
  (set) => ({
    open: false,
    setOpen: (open) => set({ open }),
  }),
);
