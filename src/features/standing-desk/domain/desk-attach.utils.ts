// Pieces left over a height adjustable desk that do not ride it (a monitor placed at the old top) and the one change that puts them on it and groups them with the desk.
// The automatic ride rule stays strict (src/features/standing-desk/domain/desk-carry.utils.ts): nothing is lifted unless the owner attaches it.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { covers, supportTop } from '@/features/plan-editor/domain/perch.utils';
import { groupItems } from '@/features/plans/domain/item-groups.utils';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { carriersOf, rideable, ridersOf } from './desk-carry.utils';

/** A piece may stand this far below a top and still be attached to it (m). */
const BELOW = 0.02;
/** A piece may float this far above a top and still be attached to it (m): a monitor at the old standing height, not a wall plant. */
const ABOVE = 0.3;
/** A top this close over the piece's elevation still counts as what it rests on (m). */
const REST_EPS = 0.02;

const rounded = (v: number) => Math.round(v * 10000) / 10000;

/** Tops a piece may stand on: the desk and the riders whose footprint is under its centre, highest first. */
function supportsFor(plan: Plan, desk: Item, riders: Item[], o: Item): number[] {
  const level = levelIdOf(plan, desk);
  const tops: number[] = [];
  for (const c of [desk, ...riders]) {
    const top = c.id === o.id ? null : supportTop(plan, level, c);
    if (top !== null && covers(c, o.x, o.y)) tops.push(top);
  }
  return tops.sort((a, b) => b - a);
}

/**
 * The pieces over the desk that stand near its top (or the top of something riding it) but do not ride it now: rideable, on the desk's level, centre over the desk,
 * elevation from 2 cm under to 30 cm over a support top. A wall plant, a wall TV, a ceiling light, floor units and a chair are never listed. Locked pieces are listed.
 * A piece in the desk's group that is rideable already rides (desk-carry.utils.ts), so it is not stranded.
 */
export function strandedOn(plan: Plan, desk: Item): Item[] {
  if (!CATALOG[desk.kind]?.lift) return [];
  const level = levelIdOf(plan, desk);
  const riders = ridersOf(plan, desk);
  const riding = carriersOf(plan); // a piece on this desk or on any other desk already goes with it
  return plan.items.filter((o) => {
    if (o.id === desk.id || riding.has(o.id) || !rideable(o)) return false;
    if (levelIdOf(plan, o) !== level || !covers(desk, o.x, o.y)) return false;
    const elev = o.elev ?? 0;
    return supportsFor(plan, desk, riders, o).some(
      (top) => elev >= top - BELOW && elev <= top + ABOVE,
    );
  });
}

function groupDeskWith(plan: Plan, desk: Item, others: Item[]): Plan | null {
  return groupItems(plan, [desk.id, ...others.map((o) => o.id)], desk.group);
}

/**
 * Put the stranded pieces (or the subset `ids`) on the desk: each goes to the highest top under it that is at or below its elevation plus 2 cm (a rider's top when it is
 * near, else the desk top), then the desk, its riders and those pieces share one group, the desk's own when it has one (its members stay), else a new one.
 * One pure change, so one undo step. The same plan when there is nothing to attach.
 */
export function attachOnDesk(plan: Plan, deskId: string, ids?: readonly string[]): Plan {
  const desk = plan.items.find((i) => i.id === deskId);
  if (!desk) return plan;
  const wanted = ids && new Set(ids);
  const list = strandedOn(plan, desk).filter((o) => !wanted || wanted.has(o.id));
  if (!list.length) return plan;
  const riders = ridersOf(plan, desk);
  const deskTop = supportTop(plan, levelIdOf(plan, desk), desk);
  const lift = new Map<string, number>();
  for (const o of list) {
    const rest =
      supportsFor(plan, desk, riders, o).find((t) => t <= (o.elev ?? 0) + REST_EPS) ?? deskTop;
    if (rest !== null) lift.set(o.id, rounded(rest));
  }
  const placed: Plan = {
    ...plan,
    items: plan.items.map((o) => (lift.has(o.id) ? { ...o, elev: lift.get(o.id) } : o)),
  };
  return groupDeskWith(placed, desk, [...riders, ...list]) ?? placed;
}

/** The desk and the pieces that ride it, in one group (the desk's own when it has one). The same plan when nothing rides the desk. */
export function groupDeskWithRiders(plan: Plan, deskId: string): Plan {
  const desk = plan.items.find((i) => i.id === deskId);
  return (desk && groupDeskWith(plan, desk, ridersOf(plan, desk))) ?? plan;
}
