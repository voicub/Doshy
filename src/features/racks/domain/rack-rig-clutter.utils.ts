// While a rack is open the pieces standing close around it that rise above the floor get out of the way (the scene sinks them like Room mode sinks another room's
// furniture: a transform, no new draw calls). Pure rule; src/features/racks/application/use-rack-clutter.ts applies it.
import type { Def } from '@/features/catalog/domain/catalog.utils';
import type { Item } from '@/features/plans/domain/plan.model';

/** Pieces within this many metres of the rack's centre are in the way (the rack's own footprint radius is added). */
export const CLUTTER_RADIUS = 2.5;
/** Anything lower than this (rugs, mats, floor lamps' bases are taller) hides nothing. */
export const CLUTTER_MIN_H = 0.3;

/** Is `item` in the way of the open rack `rack`? Not the rack itself, not its equipment, not wall pieces, not flat things, same storey, and near. */
export function isClutter(
  rack: Pick<Item, 'id' | 'x' | 'y' | 'level' | 'w' | 'd'> | undefined,
  item: Pick<Item, 'id' | 'x' | 'y' | 'level' | 'h' | 'mount'>,
  def: Pick<Def, 'wall' | 'pillar' | 'stair'> | undefined,
  levelOf: (e: { level?: string }) => string = (e) => e.level ?? '', // a piece without a level is on the first one: the plan knows its id
): boolean {
  if (!rack || !def || item.id === rack.id || item.mount) return false;
  if (def.wall || def.pillar || def.stair || item.h < CLUTTER_MIN_H) return false;
  if (levelOf(item) !== levelOf(rack)) return false;
  const reach = CLUTTER_RADIUS + Math.max(rack.w, rack.d) / 2;
  return Math.hypot(item.x - rack.x, item.y - rack.y) <= reach;
}
