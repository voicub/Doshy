import { PLATE_FIT_KEY } from '@/features/cars/domain/plate-fit.utils';
import type { Item } from '@/features/plans/domain/plan.model';

/**
 * The options that are only looks (a car's paint finish, number plate text, style and place): they come along with a copy. Any other option may name a
 * device or an address (a camera stream, a battery sensor), and a copy must not drive the same one twice, so those stay behind.
 */
const LOOK_PARAMS = ['finish', 'plate', 'plateStyle', PLATE_FIT_KEY.front, PLATE_FIT_KEY.rear];

export function lookParams(params: Item['params']): Item['params'] {
  const kept = Object.entries(params ?? {}).filter(([k]) => LOOK_PARAMS.includes(k));
  return kept.length ? Object.fromEntries(kept) : undefined;
}

/** A copy of `src` with a new id at (x, y): its size, finish, height and looks, not its Home Assistant links, lock, notes, services or rack mount. A new field of `Item` travels by default. */
export function copyOf(src: Item, id: string, x: number, y: number): Item {
  const {
    entity: _entity,
    entities: _entities,
    services: _services,
    gear: _gear,
    rack: _rack,
    mount: _mount,
    locked: _locked,
    params,
    ...rest
  } = src;
  const looks = lookParams(params);
  return { ...rest, id, x, y, ...(looks ? { params: looks } : {}) };
}
