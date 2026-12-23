import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import type { Mount } from '@/features/racks/domain/rack.model';

export const emptyPlan = (items: Item[] = []): Plan => ({
  walls: [],
  openings: [],
  rooms: [],
  items,
});

/** A rack item at its kind's size. */
export function rackItem(
  id: string,
  kind = 'rk_cab_42u_800x1000',
  x = 2,
  y = 3,
  rot = 0,
  extra: Partial<Item> = {},
): Item {
  const d = CATALOG[kind];
  return { id, kind, x, y, rot, w: d.w, d: d.d, h: d.h, ...extra };
}

/** A piece of equipment mounted in `rack` (position left for `syncMounts` to derive). */
export function gearItem(id: string, kind: string, mount: Mount, extra: Partial<Item> = {}): Item {
  const d = CATALOG[kind];
  return { id, kind, x: 0, y: 0, rot: 0, w: d.w, d: d.d, h: d.h, mount, ...extra };
}
