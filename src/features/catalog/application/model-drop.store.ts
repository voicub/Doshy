import { create } from 'zustand';
import type { PickedFile } from '@/core/utils/picked-files.utils';

/**
 * Files dropped on the app, waiting for the furniture drawer (docs/models.md, "Drop a file"): the drop host (`src/app/_shell/model-drop-host.tsx`) offers them, the
 * dashboard opens the drawer, and the drawer takes them into the model finder's "From my computer" (credit, then Import). Nothing is imported by the drop itself.
 */
type ModelDrop = {
  files: PickedFile[] | null;
  offer: (files: PickedFile[]) => void;
  take: () => void;
};

export const useModelDrop = create<ModelDrop>((set) => ({
  files: null,
  offer: (files) => set({ files }),
  take: () => set({ files: null }),
}));
