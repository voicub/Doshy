import { withChoreographies } from '@/features/arrival/domain/arrival.utils';
import { withScenes } from '@/features/scenes/domain/scenes.utils';
import { withSite } from '@/features/site/domain/site-ui.utils';
import { withOpeningDims } from './geometry.utils';
import { withDesign } from './design-fields.utils';
import type { Plan } from './plan.model';
import { STARTER_VERSION, starterPlan } from './starter-plan.utils';

/** What the persist `migrate` step of the plan store works on: the saved state, of which only the plan matters here. */
type SavedPlanState = { plan?: Plan };

/**
 * The persist version IS the starter version: when the starter flat changes, a plan saved from an older one is replaced by the new starter.
 * A plan saved at the current version is the user's own and is kept (opening dimensions filled in; building and levels preserved).
 */
export function migratePlanState<S extends SavedPlanState>(
  persisted: S | undefined,
  version: number,
): S {
  const p = (persisted ?? {}) as S;
  if (!p.plan || version < STARTER_VERSION) return { ...p, plan: starterPlan() };
  const {
    walls = [],
    openings = [],
    rooms = [],
    items = [],
    bearing,
    building,
    levels,
    voids,
    ground,
    paths,
    site,
    flows,
    added,
    scenes,
    choreographies,
    annotations,
    trace,
    maintenance,
    utilities,
    thermal,
    infra,
    twin,
  } = p.plan;
  return {
    ...p,
    plan: withDesign(
      withChoreographies(
        withScenes(
          withSite({
            walls,
            rooms,
            items,
            bearing,
            building,
            levels,
            voids,
            ground,
            paths,
            site,
            flows,
            added,
            scenes,
            choreographies,
            annotations,
            trace,
            maintenance,
            utilities,
            thermal,
            infra,
            twin,
            openings: openings.map(withOpeningDims),
          }),
        ),
      ),
    ),
  };
}
