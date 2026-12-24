import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { canTilt, normDeg } from '@/features/plans/domain/item-tilt.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';

/** The three turns of a piece: yaw about the vertical axis (`rot`), pitch about its own x axis (`rx`), roll about its own z axis (`rz`). */
export type RotateAxis = 'yaw' | 'pitch' | 'roll';

const FIELD = { pitch: 'rx', roll: 'rz' } as const;

/** Can this piece be turned on this axis? Locked pieces and, for pitch and roll, the kinds that cannot tilt (src/features/plans/domain/item-tilt.utils.ts) cannot. */
export const canRotate = (it: Item, axis: RotateAxis): boolean =>
  !it.locked && (axis === 'yaw' || canTilt(CATALOG[it.kind], it));

function turned(it: Item, axis: RotateAxis, to: (now: number) => number): Item {
  if (axis === 'yaw')
    return { ...it, rot: (((Math.round(to(it.rot) * 1000) / 1000) % 360) + 360) % 360 };
  const key = FIELD[axis];
  const value = normDeg(to(it[key] ?? 0));
  const { [key]: _old, ...rest } = it;
  return value ? { ...rest, [key]: value } : rest; // an upright piece carries no field: the saved plan stays as small as before
}

/**
 * The plan with `ids` turned by `delta` degrees on one axis, each about its own pivot (yaw about its centre, pitch and roll about its base centre). Pieces that cannot turn on the
 * axis are left alone; the same plan comes back when nothing changes. One call is one change, so one undo step. Groups call it with their ids; turning a whole group about its
 * middle is `turnMany` in multi-ops.utils.ts.
 */
export function rotateItems(
  plan: Plan,
  ids: readonly string[],
  axis: RotateAxis,
  delta: number,
): Plan {
  return mapItems(plan, ids, axis, (it) => turned(it, axis, (now) => now + delta));
}

/** The plan with the pitch and roll of `ids` set to these values (degrees; 0 clears the field). Same rules as `rotateItems`. */
export function setTilt(
  plan: Plan,
  ids: readonly string[],
  to: { rx?: number; rz?: number },
): Plan {
  const pitched =
    to.rx === undefined ? (it: Item) => it : (it: Item) => turned(it, 'pitch', () => to.rx ?? 0);
  const rolled =
    to.rz === undefined ? (it: Item) => it : (it: Item) => turned(it, 'roll', () => to.rz ?? 0);
  return mapItems(plan, ids, 'pitch', (it) => rolled(pitched(it)));
}

function mapItems(
  plan: Plan,
  ids: readonly string[],
  axis: RotateAxis,
  change: (it: Item) => Item,
): Plan {
  const set = new Set(ids);
  let moved = false;
  const items = plan.items.map((it) => {
    if (!set.has(it.id) || !canRotate(it, axis)) return it;
    const next = change(it);
    if (next.rot === it.rot && next.rx === it.rx && next.rz === it.rz) return it;
    moved = true;
    return next;
  });
  return moved ? { ...plan, items } : plan;
}
