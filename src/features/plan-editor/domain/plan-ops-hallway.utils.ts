// Editing how the building's shared corridor looks (Building.hallway). Pure: the Building panel calls `editPlan` with these, so a change is one undo step.
import { mergeHallLook, normalizeHallLook } from '@/features/plans/domain/hallway-look.utils';
import { withDefaultLevels } from './plan-ops-levels.utils';
import type { Building, HallwayLook, Plan } from '@/features/plans/domain/plan.model';

/**
 * The plan with `patch` merged into its corridor look. A nested group (`lift`, `stairDoor`, `neighbours`, `flat`) merges field by field; a field set to `undefined` goes back to its
 * default. Every value is bounded the way the scene reads it (a bad number is clamped, an unknown choice dropped), so what is saved is always what is drawn. The same plan object comes
 * back when nothing changes.
 */
export function setHallLookIn(plan: Plan, patch: HallwayLook): Plan {
  const base = withDefaultLevels(plan);
  const merged = mergeHallLook(base.building?.hallway, patch);
  const clean = cleanLook(merged);
  const current = base.building?.hallway;
  if (JSON.stringify(current ?? {}) === JSON.stringify(clean)) return plan;
  const building: Building = { ...(base.building as Building) };
  if (Object.keys(clean).length) building.hallway = clean;
  else delete building.hallway;
  return { ...base, building };
}

/** The look reduced to the fields that differ from the defaults, each bounded. */
function cleanLook(look: HallwayLook): HallwayLook {
  const full = normalizeHallLook(look);
  const def = normalizeHallLook(undefined);
  const walk = (
    raw: Record<string, unknown>,
    a: Record<string, unknown>,
    b: Record<string, unknown>,
  ): Record<string, unknown> => {
    const kept: Record<string, unknown> = {};
    for (const key of Object.keys(raw)) {
      const x = a[key];
      const y = b[key];
      if (x !== null && typeof x === 'object') {
        const sub = walk(
          raw[key] as Record<string, unknown>,
          x as Record<string, unknown>,
          y as Record<string, unknown>,
        );
        if (Object.keys(sub).length) kept[key] = sub;
      } else if (x !== y) kept[key] = key === 'mats' ? x === 'all' : x; // the plan format spells neighbour mats as a plain true or false
    }
    return kept;
  };
  return walk(look as Record<string, unknown>, full, def) as HallwayLook;
}
