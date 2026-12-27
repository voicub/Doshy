import { create } from 'zustand';
import type { DrawnCopy } from '@/features/models/domain/model-drawn.utils';

/**
 * What the scene draws of the plan's imported models right now, as each placed copy reports it (the scene's level of detail driver,
 * src/features/scene3d/presentation/model-lod-driver.tsx): the budget meter reads it. Empty until the scene has decided once.
 */
type DrawnState = {
  copies: readonly DrawnCopy[];
  set: (copies: readonly DrawnCopy[]) => void;
};

export const useDrawnModels = create<DrawnState>((set) => ({
  copies: [],
  set: (copies) => set({ copies }),
}));
