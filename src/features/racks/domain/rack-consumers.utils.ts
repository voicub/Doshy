// Small helpers for the parts of the app that treat plan items as floor pieces. A mounted piece of rack equipment is a normal plan item (devices, links, the Twin keep it)
// but its footprint, picking and collision belong to its rack's rig, so floor logic (2D drawing, 3D picking, solids, perching, colliders) skips it with these.
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { firstFree } from './rack-fit.utils';
import { isMounted, isRackItem } from './rack-geometry.utils';
import { lightLook } from './rack-light.utils';
import { addGear, duplicateRack } from './rack-ops.utils';

export { isMounted, isRackItem };

/** The items that stand on the floor or on a surface: no rack equipment. The same array when nothing is mounted (the usual case allocates nothing). */
export function floorItems<T extends Pick<Item, 'mount'>>(items: T[]): T[] {
  return items.some(isMounted) ? items.filter((i) => !isMounted(i)) : items;
}

/** Every Home Assistant entity an item is linked to: its primary one, the extra ones of rack equipment and a rack's door contacts. What "is this entity on the plan" asks. */
export const entitiesOfItem = (it: Pick<Item, 'entity' | 'entities' | 'rack'>): string[] =>
  [
    it.entity,
    ...(it.entities ?? []),
    it.rack?.door,
    it.rack?.rearDoor,
    it.rack?.light?.entity,
  ].filter((e): e is string => !!e);

/**
 * The rack side of copying a list of items to somewhere else (another level, a plan merge): a copy drives nothing (no extra entities, door contacts, light entity, serial, asset or
 * notes, the label stays) and a mounted piece follows the copy of its rack (`ids` maps the old id of every copied item to its new one); with no copied rack it
 * is a plain item. The caller sets the new `id` and the primary `entity`.
 */
export function unlinkedCopy(it: Item, ids: ReadonlyMap<string, string>): Item {
  const { entities: _es, rack: meta, gear, mount, ...rest } = it;
  const next: Item = { ...rest, ...lightLook(meta?.light) }; // the strip's look travels, never its light entity
  if (gear?.label) next.gear = { label: gear.label };
  const rack = mount && ids.get(mount.rack);
  if (mount && rack) next.mount = { ...mount, rack };
  return next;
}

/**
 * Copy/paste of a rack or a mounted piece with the rack rules. A rack comes with its equipment (as `duplicateRack`: no entity links) and lands at `at`; a mounted piece
 * goes to the first free place of its rack and face (its labels travel, its entity links do not). Null when `src` is neither, or a piece finds no room: the caller
 * then drops a plain floor copy. Returns the new item's id.
 */
export function cloneInRack(
  plan: Plan,
  src: Item,
  at: { x: number; y: number; rot: number },
): { plan: Plan; id: string } | null {
  if (isRackItem(src)) {
    const dup = duplicateRack(plan, src.id);
    if (!dup) return null;
    const items = dup.plan.items.map((i) => (i.id === dup.id ? { ...i, ...at } : i));
    return { plan: { ...dup.plan, items }, id: dup.id };
  }
  const rack = src.mount && plan.items.find((i) => i.id === src.mount?.rack);
  if (!src.mount || !rack) return null;
  const face = src.mount.face;
  const free = firstFree(rack, plan.items, src.kind, { face });
  if (!free) return null;
  const label = src.gear?.label;
  const made = addGear(
    plan,
    rack.id,
    src.kind,
    { ...free, face },
    label ? { gear: { label } } : {},
  );
  if (!made) return null;
  const items = made.plan.items.map((i) =>
    i.id === made.id && src.color ? { ...i, color: src.color } : i,
  );
  return { plan: { ...made.plan, items }, id: made.id };
}
