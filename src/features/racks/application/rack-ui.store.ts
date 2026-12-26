import { create } from 'zustand';
import { useStore } from '@/features/plans/application/plans.store';

/** How long "Locate" blinks a device's LED (ms). */
export const LOCATE_MS = 6000;

/**
 * The Rack Manager's view state (never saved in the plan). `open` = the rack the Rack panel and the 3D view are open on: its doors swing open (a VIEW action: a door linked
 * to a contact sensor keeps its real state), the camera eases to its front. `selected` = a mounted piece highlighted in the panel and in 3D. `locate` blinks a piece's LED
 * for a few seconds (`n` re-triggers the same one). The panel, the 3D rig and the camera all read this one store.
 */
type RackUi = {
  open: string | null;
  face: 'front' | 'rear';
  selected: string | null;
  locate: { id: string; n: number; until: number } | null;
  /** The camera has been asked to frame the open rack (n re-triggers). */
  frame: { id: string; n: number } | null;
  /** The panel's `Close door` was pressed: the view doors are shut again although the rack is open. A door linked to a contact sensor ignores it (the sensor decides). */
  doorShut: boolean;
  /** An embedded rack view (`?embed=1&view=rack`): the rack stays open (a tap beside it does not close it) and keeps its scene chip, since there is no Rack panel. */
  pinned: boolean;
  setDoorShut: (shut: boolean) => void;
  pinRack: (rackId: string) => void;
  openRack: (rackId: string) => void;
  closeRack: () => void;
  setFace: (face: 'front' | 'rear') => void;
  select: (itemId: string | null) => void;
  locateItem: (itemId: string, now?: number) => void;
};

export const useRackUi = create<RackUi>((set) => ({
  open: null,
  face: 'front',
  selected: null,
  locate: null,
  frame: null,
  doorShut: false,
  pinned: false,
  setDoorShut: (doorShut) => set({ doorShut }),
  pinRack: (rackId) => {
    useRackUi.getState().openRack(rackId);
    set({ pinned: true });
  },
  openRack: (rackId) => {
    // Room mode docks its device list at the right edge, where the Rack panel sits, and frames the room: opening a rack leaves it
    if (useStore.getState().isolatedRoom) useStore.getState().setIsolatedRoom(null);
    set((s) => ({
      open: rackId,
      face: 'front',
      selected: null,
      doorShut: false,
      frame: { id: rackId, n: (s.frame?.n ?? 0) + 1 },
    }));
  },
  closeRack: () =>
    set((s) => (s.pinned ? s : { open: null, selected: null, locate: null, doorShut: false })),
  setFace: (face) =>
    set((s) => ({ face, frame: s.open ? { id: s.open, n: (s.frame?.n ?? 0) + 1 } : s.frame })),
  select: (selected) => set({ selected }),
  locateItem: (id, now = Date.now()) =>
    set((s) => ({
      locate: { id, n: (s.locate?.n ?? 0) + 1, until: now + LOCATE_MS },
      selected: id,
    })),
}));
