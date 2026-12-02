import { useStore } from '@/features/plans/application/plans.store';
import { buildImport } from '@/features/floor-import/domain/import-plan.utils';
import { placeMeasured, tidyMeasured } from '@/features/floor-import/domain/import-prepare.utils';
import { useFloorImport } from './floor-import.store';

/**
 * Applies the previewed import to the plan as ONE undo step and leaves the import. The plan is rebuilt from the current plan inside the edit, so
 * anything that changed while the preview was open is kept. Returns the level the result lives on (a new level for "add as a new floor"), or null when there is nothing to apply.
 */
export function applyImport(): string | null {
  const ui = useFloorImport.getState();
  if (!ui.parsed || !ui.tidy) return null;
  const placed = placeMeasured(tidyMeasured(ui.parsed, ui.tidy).measured, {
    ...ui.place,
    match: ui.match,
  });
  let level: string | null = null;
  const store = useStore.getState();
  store.editPlan((plan) => {
    const built = buildImport(plan, placed, ui.options);
    level = built.level;
    return built.plan;
  });
  if (level && ui.options.mode === 'level') store.setActiveLevel(level);
  store.setTool('select');
  ui.clear();
  return level;
}
