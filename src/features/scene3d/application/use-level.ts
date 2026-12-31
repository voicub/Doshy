import { createContext, useContext, useMemo } from 'react';
import { useExplodedActive } from '@/core/lib/exploded.store';
import { useStore } from '@/features/plans/application/plans.store';
import {
  levelVisibility,
  type LevelVisibility,
} from '@/features/scene3d/domain/level-visibility.utils';
import { useWalking } from '@/features/walkthrough/application/walk.store';

/** Which storey a subtree belongs to: its walls, items and labels read this instead of the whole plan. */
export const LevelCtx = createContext<{ id: string; elevation: number; active: boolean }>({
  id: 'L0',
  elevation: 0,
  active: true,
});
export const useLevel = () => useContext(LevelCtx);

/** Cut-away lowers the walls of the storey being worked on only; the others stand at full height. A walker stands among walls at their full height. */
export function useCutaway() {
  const cut = useStore((s) => s.cutaway);
  const { active } = useContext(LevelCtx);
  const walking = useWalking();
  return cut && active && !walking;
}

/** Which storeys are shown (the rule: domain/level-visibility.utils.ts). */
export function useLevelVisibility(): LevelVisibility {
  const levelsRaw = useStore((s) => s.plan.levels);
  const view = useStore((s) => s.view);
  const active = useStore((s) => s.activeLevel);
  const levelView = useStore((s) => s.levelView);
  const walking = useWalking(); // a walker sees every storey: the ceiling over their head is the floor above
  const lifted = useExplodedActive(); // so does the exploded view: the whole stack is the point
  return useMemo(
    () => levelVisibility(levelsRaw, view, active, levelView, walking || lifted),
    [levelsRaw, view, active, levelView, walking, lifted],
  );
}
