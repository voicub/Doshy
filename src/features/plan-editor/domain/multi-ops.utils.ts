// Changes to several pieces at once (the "Select several" panel, the arrow keys and a drag of a selection). Pure: each takes the plan and the selected ids and returns the new plan,
// so one call is one undo step. Locked pieces stay where they are and keep their height; the others keep their offsets to each other.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { dropOrphanFlows } from '@/features/energy/domain/flows.utils';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { groupItems, groupable, regroupCopies } from '@/features/plans/domain/item-groups.utils';
import type { Item, Plan, Pt, Sel } from '@/features/plans/domain/plan.model';
import { cloneInRack, isRackItem } from '@/features/racks/domain/rack-consumers.utils';
import { deleteRack } from '@/features/racks/domain/rack-ops.utils';
import { uid } from '@/core/utils/uid.utils';
import { copyOf } from './item-copy.utils';
import { covers, supportTop } from './perch.utils';

const DEG = Math.PI / 180;
const mm = (n: number) => Math.round(n * 1000) / 1000;
const r4 = (n: number) => Math.round(n * 10000) / 10000;

/** What is selected: the several of a multi selection, else the one piece of `sel`, else nothing. */
export function selectionIds(sel: Sel, multi: readonly string[]): readonly string[] {
  if (multi.length > 1) return multi;
  return sel?.type === 'item' ? [sel.id] : [];
}

const pick = (plan: Plan, ids: readonly string[]): Item[] => {
  const want = new Set(ids);
  return plan.items.filter((i) => want.has(i.id));
};

/** The middle of the box the pieces' centres span (what Turn pivots on). */
export function centreOf(items: readonly Pick<Item, 'x' | 'y'>[]): Pt {
  if (!items.length) return { x: 0, y: 0 };
  const xs = items.map((i) => i.x);
  const ys = items.map((i) => i.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

/** Rewrite the unlocked pieces of `ids`; the same plan when `fn` returns nothing new for any. */
function rewrite(plan: Plan, ids: readonly string[], fn: (i: Item) => Item): Plan {
  const want = new Set(ids);
  let changed = false;
  const items = plan.items.map((i) => {
    if (!want.has(i.id) || i.locked) return i;
    const next = fn(i);
    if (next !== i) changed = true;
    return next;
  });
  return changed ? { ...plan, items } : plan;
}

/** Slide the pieces by (dx, dy) metres in the plan. */
export function moveItemsBy(plan: Plan, ids: readonly string[], dx: number, dy: number): Plan {
  if (dx === 0 && dy === 0) return plan;
  return rewrite(plan, ids, (i) => ({ ...i, x: mm(i.x + dx), y: mm(i.y + dy) }));
}

/** Turn the pieces `deg` degrees clockwise about the middle of the selection: each moves round it and turns by the same angle. */
export function turnItemsBy(plan: Plan, ids: readonly string[], deg: number): Plan {
  const c = centreOf(pick(plan, ids));
  const sin = Math.sin(deg * DEG);
  const cos = Math.cos(deg * DEG);
  return rewrite(plan, ids, (i) => {
    const dx = i.x - c.x;
    const dy = i.y - c.y;
    return {
      ...i,
      x: mm(c.x + dx * cos - dy * sin),
      y: mm(c.y + dx * sin + dy * cos),
      rot: (((Math.round((i.rot + deg) * 1000) / 1000) % 360) + 360) % 360,
    };
  });
}

/** Raise (or lower, negative) the pieces by `d` metres; none goes below the floor. */
export function liftItemsBy(plan: Plan, ids: readonly string[], d: number): Plan {
  return rewrite(plan, ids, (i) => {
    const elev = Math.max(0, r4((i.elev ?? 0) + d));
    return elev === (i.elev ?? 0) ? i : { ...i, elev: elev || undefined };
  });
}

/** Put every piece at `elev` metres above the floor. */
export function setItemsElev(plan: Plan, ids: readonly string[], elev: number): Plan {
  const v = Math.max(0, r4(elev));
  return rewrite(plan, ids, (i) => (v === (i.elev ?? 0) ? i : { ...i, elev: v || undefined }));
}

/** Remove the pieces and the energy lines that ended at them. A rack goes with its equipment set on the floor in front of it (like deleting one rack), never left hanging in the air. */
export function removeItems(plan: Plan, ids: readonly string[]): Plan {
  let base = plan;
  for (const id of ids) {
    const it = base.items.find((i) => i.id === id);
    if (it && isRackItem(it)) base = deleteRack(base, id, 'unmount') ?? base;
  }
  const gone = new Set(ids);
  return dropOrphanFlows({ ...base, items: base.items.filter((i) => !gone.has(i.id)) });
}

/** Copy the pieces `(dx, dy)` away from where they stand. Pieces that were grouped come back as a new group of their own. Returns the plan and the ids of the copies. */
export function duplicateItems(
  plan: Plan,
  ids: readonly string[],
  dx: number,
  dy: number,
): { plan: Plan; ids: string[] } {
  let next = plan;
  const made: Item[] = [];
  const madeIds: string[] = [];
  for (const src of pick(plan, ids)) {
    const at = { x: mm(src.x + dx), y: mm(src.y + dy), rot: src.rot };
    const rack = isRackItem(src) ? cloneInRack(next, src, at) : null;
    if (rack) {
      next = rack.plan;
      madeIds.push(rack.id);
    } else {
      const id = uid();
      made.push(copyOf(src, id, at.x, at.y));
      madeIds.push(id);
    }
  }
  const items = regroupCopies(made);
  return {
    plan: items.length ? { ...next, items: [...next.items, ...items] } : next,
    ids: madeIds,
  };
}

/**
 * Set the other pieces of the selection down on the top of the height adjustable desk in it (the elevation of its top) and group them with it, so they rise and fall with it.
 * A piece whose centre is not over the desk stays as it is. Null when the selection holds no such desk or nothing over it.
 */
export function putOnDesk(plan: Plan, ids: readonly string[]): Plan | null {
  const chosen = pick(plan, ids);
  const desk = chosen.find((i) => CATALOG[i.kind]?.lift);
  if (!desk || chosen.length < 2) return null;
  const top = supportTop(plan, levelIdOf(plan, desk), desk);
  if (top === null) return null;
  const onTop = chosen.filter((i) => i !== desk && groupable(i) && covers(desk, i.x, i.y));
  if (!onTop.length) return null;
  const want = new Set(onTop.map((i) => i.id));
  const seated: Plan = {
    ...plan,
    items: plan.items.map((i) => (want.has(i.id) ? { ...i, elev: r4(top) } : i)),
  };
  return groupItems(seated, [desk.id, ...onTop.map((i) => i.id)], desk.group);
}
