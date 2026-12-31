// Keeps the optional design fields of a plan (`annotations`, `trace`, and each room's `floorPhoto`) valid when a plan is loaded from storage, the server or a file. Same job as `withSite`.
import { sanitizeAnnotations } from '@/features/plan-editor/domain/annotations.utils';
import { withFloorPhotos } from '@/features/floor-photo/domain/floor-photo.utils';
import { withRoomFans } from './room-fans.utils';
import { withMaterials } from './plan-materials.utils';
import type { Plan } from './plan.model';
import { withMaintenance } from '@/features/maintenance/domain/maintenance.utils';
import { withUtilities } from '@/features/utilities/domain/utilities.utils';
import { sanitizeTrace } from '@/features/trace/domain/trace.utils';
import { withThermal } from '@/features/thermal/domain/thermal.model';
import { withInfra } from '@/features/utilities-layers/domain/infra.utils';
import { withTwin } from '@/features/twin-sync/domain/twin-prefs.utils';
import { withRacks } from '@/features/racks/domain/rack-sanitize.utils';
import { withItemTints } from '@/features/models/domain/model-tint.utils';
import { withItemSkins } from '@/features/models/domain/model-skin.utils';
import { withItemSurfaces } from '@/features/models/domain/model-surface.utils';
import { withItemTilts } from './item-tilt.utils';
import { dissolveSmallGroups } from './item-groups.utils';

/** The plan with `annotations`, `trace` and the rooms' `floorPhoto` made valid. The same object when there is nothing to fix (nearly always); a plan without either stays without it. */
export function withDesign(plan: Plan): Plan {
  // photos first: a floor whose photo is unusable keeps its material; the upkeep tasks and the pipes (src/features/maintenance/domain/maintenance.utils.ts, src/features/utilities/domain/utilities.utils.ts) ride along; the rooms' fans are checked last
  return dissolveSmallGroups(
    withItemTilts(
      withRacks(
        withRoomFans(
          withTwin(
            withInfra(
              withThermal(
                withUtilities(
                  withMaintenance(
                    withMaterials(
                      withFloorPhotos(
                        withNotesAndTrace(withItemSurfaces(withItemSkins(withItemTints(plan)))),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

function withNotesAndTrace(plan: Plan): Plan {
  if (plan.annotations === undefined && plan.trace === undefined) return plan;
  const { annotations: rawNotes, trace: rawTrace, ...rest } = plan;
  const annotations = sanitizeAnnotations(rawNotes);
  const trace = sanitizeTrace(rawTrace);
  if (JSON.stringify([annotations, trace]) === JSON.stringify([rawNotes, rawTrace])) return plan;
  return { ...rest, ...(annotations ? { annotations } : {}), ...(trace ? { trace } : {}) };
}
