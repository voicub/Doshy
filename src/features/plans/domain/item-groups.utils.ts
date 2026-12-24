// Groups of items: `Item.group` is the same string on every member. A group has two members at least and lives on one level; a group that falls below that dissolves.
// Selecting one member selects them all (src/features/plan-editor/application/multi-select.store.ts); a group that holds a height adjustable desk rides with it
// (src/features/standing-desk/domain/desk-carry.utils.ts). Rack equipment is never grouped: it belongs to its rack.
import { isMounted } from '@/features/racks/domain/rack-geometry.utils';
import { uid } from '@/core/utils/uid.utils';
import { levelIdOf } from './levels.utils';
import type { Item, Plan } from './plan.model';

/** Can this item be put in a group? Not rack equipment (a mounted piece stays with its rack). */
export const groupable = (it: Item): boolean => !isMounted(it);

/** Every member of the group `group`, in plan order. */
export const membersOf = (plan: Pick<Plan, 'items'>, group: string): Item[] =>
  plan.items.filter((i) => i.group === group);

/** The ids of `ids` plus every other member of the groups they belong to (clicking one member takes the whole group). */
export function expandGroups(plan: Pick<Plan, 'items'>, ids: readonly string[]): string[] {
  const wanted = new Set(ids);
  const groups = new Set<string>();
  for (const i of plan.items) if (wanted.has(i.id) && i.group) groups.add(i.group);
  if (!groups.size) return [...wanted];
  return plan.items
    .filter((i) => wanted.has(i.id) || (i.group && groups.has(i.group)))
    .map((i) => i.id);
}

/**
 * The plan with every group made valid: a group id must be a non-empty string on a piece that can be grouped, and a group keeps two members on one level at least, else it is
 * dissolved. The same plan back when there is nothing to fix (the usual case costs one scan for the field).
 */
export function dissolveSmallGroups(plan: Plan): Plan {
  if (!plan.items.some((i) => i.group !== undefined)) return plan;
  const valid = (i: Item): string | null =>
    typeof i.group === 'string' && i.group && groupable(i)
      ? `${i.group}|${levelIdOf(plan, i)}`
      : null;
  const count = new Map<string, number>();
  for (const i of plan.items) {
    const k = valid(i);
    if (k) count.set(k, (count.get(k) ?? 0) + 1);
  }
  let changed = false;
  const items = plan.items.map((i) => {
    if (i.group === undefined) return i;
    const k = valid(i);
    if (k && (count.get(k) ?? 0) >= 2) return i;
    changed = true;
    const { group: _group, ...rest } = i;
    return rest;
  });
  return changed ? { ...plan, items } : plan;
}

/**
 * Put `ids` in one new group. The items must be groupable and on one level, two at least: else null. Members left behind in an older group stay in it while two remain.
 * `group` is the new id (a parameter so a test can name it).
 */
export function groupItems(plan: Plan, ids: readonly string[], group: string = uid()): Plan | null {
  const wanted = new Set(ids);
  const chosen = plan.items.filter((i) => wanted.has(i.id));
  if (chosen.length < 2 || !chosen.every(groupable)) return null;
  const level = levelIdOf(plan, chosen[0]);
  if (!chosen.every((i) => levelIdOf(plan, i) === level)) return null;
  return dissolveSmallGroups({
    ...plan,
    items: plan.items.map((i) => (wanted.has(i.id) ? { ...i, group } : i)),
  });
}

/** Take `ids` out of their groups. The same plan when none was in one. */
export function ungroupItems(plan: Plan, ids: readonly string[]): Plan {
  const wanted = new Set(ids);
  if (!plan.items.some((i) => wanted.has(i.id) && i.group !== undefined)) return plan;
  return dissolveSmallGroups({
    ...plan,
    items: plan.items.map((i) => {
      if (!wanted.has(i.id) || i.group === undefined) return i;
      const { group: _group, ...rest } = i;
      return rest;
    }),
  });
}

/** Take the whole group of every one of `ids` apart (what Ungroup means: the group goes, not just the picked members). */
export function ungroupAll(plan: Plan, ids: readonly string[]): Plan {
  return ungroupItems(plan, expandGroups(plan, ids));
}

/** A fresh group id for every group in `items`, for a copy of them (a copied level, a duplicated selection): the copy never joins the original's group. */
export function regroupCopies(copies: Item[]): Item[] {
  const renamed = new Map<string, string>();
  return copies.map((i) => {
    if (!i.group) return i;
    if (!renamed.has(i.group)) renamed.set(i.group, uid());
    return { ...i, group: renamed.get(i.group) };
  });
}
