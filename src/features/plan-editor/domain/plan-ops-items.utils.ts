import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { swings } from '@/features/plans/domain/openings.utils';
import { classify, clearWalls, doorSwing, settleItem, swingHitsFootprint } from './placement.utils';
import type { Item, Opening, Plan, Wall } from '@/features/plans/domain/plan.model';
import { isMounted } from '@/features/racks/domain/rack-consumers.utils';

/**
 * Apply typed values to an item without ever leaving it inside a wall. A typed X/Y moves the item from where it
 * stands toward the typed spot and stops at the wall in the way (as dragging does, so it cannot jump to the far side);
 * a typed size or rotation is simply cleared out of any wall it now overlaps. `moved` reports that the typed position was changed.
 */
export function typedItemPatch(
  walls: Wall[],
  item: Item,
  def: { wall?: boolean; h: number },
  p: Partial<Item>,
): { patch: Partial<Item>; moved: boolean } {
  const next = { ...item, ...p };
  const cls = classify(def, item.kind);
  const shifts = p.x !== undefined || p.y !== undefined;
  // where the item stands now, under its new size and rotation
  const here = { ...next, ...clearWalls({ ...next, x: item.x, y: item.y }, walls, cls) };
  const c = shifts
    ? settleItem(here, { x: next.x, y: next.y }, walls, cls, false)
    : clearWalls(next, walls, cls);
  const moved = Math.hypot(c.x - next.x, c.y - next.y) > 1e-4;
  return { patch: moved ? { ...p, x: c.x, y: c.y } : p, moved };
}

/** Floor items a door (or casement window) hits while it swings open: its quarter disc overlaps the footprint at a height the leaf occupies. */
export function doorSwingBlockers(plan: Plan, o: Opening): Item[] {
  const wall = plan.walls.find((w) => w.id === o.wallId);
  if (!wall || !swings(o)) return []; // sliding, rolling and fixed openings have no swing
  const sw = doorSwing(o, wall);
  return plan.items.filter((i) => {
    const def = CATALOG[i.kind];
    if (
      isMounted(i) ||
      !def ||
      def.stair === 'step' ||
      classify({ wall: def.wall, h: i.h }, i.kind) !== 'floor'
    )
      return false; // entry steps sit outside the door: its leaf swings over them
    const base = i.elev ?? 0;
    if (base >= o.sill + o.height || base + i.h <= o.sill) return false; // passes above or below the leaf
    return swingHitsFootprint(sw, o.width, i);
  });
}
