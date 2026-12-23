// The one plan edit of the rack family of Twin health: "Add to rack" for a device Home Assistant keeps in the homelab. The rack is chosen when the fix is applied (so a bulk
// run fills the roomiest rack and moves on to the next when it is full), and the piece is never added twice: a device whose entities the plan already links is left alone. Pure.
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { firstFree, usedRows } from './rack-fit.utils';
import { addManyGear, racksOf } from './rack-ops.utils';
import { linkedEntityIds } from './rack-import.utils';
import { MAX_GEAR_ENTITIES, MAX_LABEL } from './rack.model';

/** What to mount: the catalog kind, the front plate label and the Home Assistant entities to link (the primary one first). */
export type RackGearPlan = {
  kind: string;
  label: string;
  entity?: string;
  entities: string[];
  face?: 'front' | 'rear';
};

/** The rack with the most free rows among those the kind fits in, from the plan's order; null when none has room. */
export function roomiestRack(plan: Plan, kind: string, face?: 'front' | 'rear'): Item | null {
  let best: { rack: Item; free: number } | null = null;
  for (const rack of racksOf(plan)) {
    if (!firstFree(rack, plan.items, kind, { fromTop: true, face })) continue;
    const { free } = usedRows(rack, plan.items);
    if (!best || free > best.free) best = { rack, free };
  }
  return best?.rack ?? null;
}

/** The plan with the piece mounted in the roomiest rack that fits it, from the top. The same plan when it is already linked, or no rack has room. */
export function addToBestRack(plan: Plan, gear: RackGearPlan): Plan {
  const linked = linkedEntityIds(plan);
  if ([gear.entity, ...gear.entities].some((id) => !!id && linked.has(id))) return plan;
  const rack = roomiestRack(plan, gear.kind, gear.face);
  if (!rack) return plan;
  const extra: Partial<Pick<Item, 'entity' | 'entities' | 'gear'>> = {
    ...(gear.entity ? { entity: gear.entity } : {}),
    ...(gear.entities.length ? { entities: gear.entities.slice(0, MAX_GEAR_ENTITIES) } : {}),
    gear: { label: gear.label.slice(0, MAX_LABEL) },
  };
  return addManyGear(plan, rack.id, [{ kind: gear.kind, face: gear.face, extra }]).plan;
}
