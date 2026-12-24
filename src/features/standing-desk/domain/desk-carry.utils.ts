// Things that stand on a height adjustable desk go up and down with it. The relation is the one pieces that perch use (src/features/plan-editor/domain/perch.utils.ts):
// a piece rides a desk when its centre is over the desk's footprint and its elevation is the desk's top (4 mm); what stands on a piece that rides rides too (a mug on a book on the desk).
// A group that holds a desk rides with it (src/features/plans/domain/item-groups.utils.ts): every rideable member goes by the same distance, whatever its elevation.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { hangsFromCeiling } from '@/features/catalog/domain/light-model-role.utils';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { isMounted } from '@/features/racks/domain/rack-consumers.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { covers, supportTop } from '@/features/plan-editor/domain/perch.utils';
import {
  clampHeight,
  deskHeight,
  deskRange,
  snapHeight,
  withDeskHeight,
} from './desk-height.utils';

/** A piece this close to a top stands on it (m): the top is rounded to the millimetre. */
const RIDE_EPS = 0.004;

export const rideable = (o: Item) => {
  const def = CATALOG[o.kind];
  return (
    !!def &&
    !isMounted(o) &&
    !def.wall &&
    !def.stair &&
    !def.pillar &&
    !hangsFromCeiling(o.kind, def)
  ); // rack equipment moves with its rack
};

/** What rides `desk` by the strict rule, plus everything standing (strictly) on `seeds`, which ride already: the carrier loop. */
function strictRiders(plan: Plan, desk: Item, seeds: Item[] = []): Item[] {
  const level = levelIdOf(plan, desk);
  const found = new Map<string, Item>(seeds.map((s) => [s.id, s]));
  const carriers: Item[] = [desk, ...seeds];
  for (let c = carriers.pop(); c; c = carriers.pop()) {
    const top = supportTop(plan, level, c);
    if (top === null) continue;
    for (const o of plan.items) {
      if (o.id === desk.id || found.has(o.id) || !rideable(o)) continue;
      if (levelIdOf(plan, o) !== level || Math.abs((o.elev ?? 0) - top) > RIDE_EPS) continue;
      if (!covers(c, o.x, o.y)) continue;
      found.set(o.id, o);
      carriers.push(o);
    }
  }
  return [...found.values()];
}

const isDesk = (o: Item) => !!CATALOG[o.kind]?.lift;

/**
 * Every piece that rides the desk `desk`, directly or through another piece, at the desk's stored height. The strict rule decides for each desk; on top of it the FIRST desk
 * of a group (plan order) also carries the rideable members of its group that ride no desk strictly, at any elevation (a monitor left at the old top). A group with two desks
 * gives each its own strict riders, and the loose members go with the first. Pieces that cannot ride (wall, ceiling, stair, pillar, rack equipment) and other desks never are lifted.
 */
export function ridersOf(plan: Plan, desk: Item): Item[] {
  const strict = strictRiders(plan, desk);
  if (!desk.group || plan.items.find((o) => o.group === desk.group && isDesk(o))?.id !== desk.id)
    return strict;
  const level = levelIdOf(plan, desk);
  const taken = new Set(strict.map((o) => o.id));
  for (const d of plan.items)
    if (d.id !== desk.id && isDesk(d)) for (const o of strictRiders(plan, d)) taken.add(o.id);
  const loose = plan.items.filter(
    (o) =>
      o.group === desk.group &&
      o.id !== desk.id &&
      !taken.has(o.id) &&
      !isDesk(o) &&
      rideable(o) &&
      levelIdOf(plan, o) === level,
  );
  return loose.length ? strictRiders(plan, desk, loose) : strict;
}

/** The same plan with the desk `id` set to `height` (clamped, to the millimetre) and everything riding it moved by the same distance: one change, so one undo step. Returns the plan itself when nothing changes. */
export function setDeskHeightIn(plan: Plan, id: string, height: number): Plan {
  const desk = plan.items.find((i) => i.id === id);
  const def = desk && CATALOG[desk.kind];
  const range = deskRange(def);
  if (!desk || !def || !range) return plan;
  const was = deskHeight(desk.params, range);
  const now = snapHeight(clampHeight(range, height));
  if (now === was) return plan;
  const world = ((now - was) * desk.h) / def.h; // a resized desk lifts its top by the same share
  const ids = new Set(ridersOf(plan, desk).map((o) => o.id));
  return {
    ...plan,
    items: plan.items.map((o) => {
      if (o.id === id) return { ...o, params: withDeskHeight(o.params, range, now) };
      if (!ids.has(o.id)) return o;
      return { ...o, elev: Math.round(((o.elev ?? 0) + world) * 10000) / 10000 };
    }),
  };
}

const cache = new WeakMap<Item[], Map<string, string>>();

/** Rider id to the id of the desk it rides, for every desk of the plan. The same map comes back while the items array is the same, so it is a cheap store selector input. */
export function carriersOf(plan: Plan): Map<string, string> {
  const hit = cache.get(plan.items);
  if (hit) return hit;
  const out = new Map<string, string>();
  for (const d of plan.items)
    if (CATALOG[d.kind]?.lift)
      for (const r of ridersOf(plan, d)) if (!out.has(r.id)) out.set(r.id, d.id);
  cache.set(plan.items, out);
  return out;
}
