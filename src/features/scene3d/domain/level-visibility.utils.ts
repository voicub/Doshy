import { sortedLevels } from '@/features/plans/domain/levels.utils';
import type { Level } from '@/features/plans/domain/plan.model';
import type { LevelView, View } from '@/features/plans/domain/plan-view-state.model';

export type LevelVisibility = {
  levels: Level[];
  activeId: string;
  visible: Record<string, boolean>;
};

/**
 * Which storeys are shown. Live view follows the level switcher (all / up to the active level / only it);
 * the edit views show the stack up to the active level so what is edited sits on top of what carries it.
 * A walker sees every storey: the ceiling over their head is the floor above.
 */
export function levelVisibility(
  levelsRaw: Level[] | undefined,
  view: View,
  active: string,
  levelView: LevelView,
  walking: boolean,
): LevelVisibility {
  const levels = sortedLevels({ levels: levelsRaw });
  const act = levels.find((l) => l.id === active) ?? levels[0];
  const visible: Record<string, boolean> = {};
  for (const l of levels) {
    const mode = walking ? 'all' : view === 'live' ? levelView : 'upTo';
    visible[l.id] =
      mode === 'all' || (mode === 'only' ? l.id === act.id : l.elevation <= act.elevation + 1e-6);
  }
  return { levels, activeId: act.id, visible };
}
