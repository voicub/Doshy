// Things that stand on a height adjustable desk go up and down with it. The relation is the one pieces that perch use (src/features/plan-editor/domain/perch.utils.ts):
// a piece rides a desk when its centre is over the desk's footprint and its elevation is the desk's top; what stands on a piece that rides rides too (a mug on a book on the desk).
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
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

const rideable = (o: Item) => {
  const def = CATALOG[o.kind];
  return (
    !!def && !isMounted(o) && !def.wall && !def.stair && !def.pillar && !/ceiling/.test(o.kind)
  ); // rack equipment moves with its rack
};

/** Every piece that rides the desk `desk`, directly or through another piece, at the desk's stored height. */
export function ridersOf(plan: Plan, desk: Item): Item[] {
  const level = levelIdOf(plan, desk);
  const found = new Map<string, Item>();
  const carriers: Item[] = [desk];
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
