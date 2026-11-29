import { useStore } from '@/features/plans/application/plans.store';
import { activeLevelId } from '@/features/plans/domain/levels.utils';
import { useWallUi } from '@/features/plan-editor/application/wall-ui.store';
import { wallsToAccept } from '@/features/trace/domain/trace-accept.utils';
import { useTraceUi } from './trace-ui.store';

/**
 * Adds the suggested walls with these ids (all of them without `ids`) to the active level, in the Wall tool's current style, as ONE undo step,
 * through the same wall record `addWall` makes. Walls already on the level are not doubled. The accepted suggestions leave the list. Returns how many walls were added.
 */
export function acceptSuggestions(ids?: number[]): number {
  const ui = useTraceUi.getState();
  const state = useStore.getState();
  const trace = state.plan.trace;
  if (!trace) return 0;
  const chosen = ui.suggestions.filter((s) => !ids || ids.includes(s.id));
  const walls = wallsToAccept(
    state.plan,
    trace,
    chosen,
    activeLevelId(state),
    useWallUi.getState().style,
  );
  if (walls.length) state.editPlan((p) => ({ ...p, walls: [...p.walls, ...walls] }));
  ui.drop(chosen.map((s) => s.id));
  return walls.length;
}
