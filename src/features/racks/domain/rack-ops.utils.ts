// Plan edits of the Rack Manager as pure `Plan -> Plan` functions. Apply them with the store's `editPlan` (one commit = one undo step, and `syncMounts` runs on it).
// Every function that can refuse answers `null` (nothing changed) instead of throwing; the UI says why with `checkFit`.
import { uid } from '@/core/utils/uid.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { checkFit, compactMoves, firstFree, type Face, type FitResult } from './rack-fit.utils';
import { lightLook } from './rack-light.utils';
import { gearDefOf, isRackItem } from './rack-geometry.utils';
import type { Mount } from './rack.model';

/** How far in front of a rack a piece is set down when it leaves it, and the gap between those pieces (m). */
const UNMOUNT_OFFSET = 0.35;

const itemOf = (plan: Plan, id: string): Item | undefined => plan.items.find((i) => i.id === id);
const swap = (plan: Plan, id: string, fn: (it: Item) => Item): Plan => ({
  ...plan,
  items: plan.items.map((i) => (i.id === id ? fn(i) : i)),
});

/** The pieces mounted in a rack, lowest row first (0U pieces last). */
export function mountedIn(plan: Plan, rackId: string): Item[] {
  return plan.items
    .filter((i) => i.mount?.rack === rackId)
    .sort((a, b) => (a.mount?.u || 99) - (b.mount?.u || 99));
}

/** Every rack of a level (all levels when `level` is undefined). */
export const racksOf = (plan: Plan, level?: string): Item[] =>
  plan.items.filter(
    (i) => isRackItem(i) && (level === undefined || i.level === level || (!i.level && !level)),
  );

/** Why a place is refused, in a sentence the panel can show. */
export function fitSentence(r: FitResult): string {
  if (r.ok) return '';
  switch (r.why) {
    case 'range':
      return 'That is outside the rack.';
    case 'width':
      return 'This piece is wider than the rack.';
    case 'depth':
      return 'This piece is deeper than the rack.';
    case 'side':
      return 'That side already has a vertical strip.';
    case 'unknown':
      return 'That cannot be mounted.';
    default:
      return 'Something is already there.';
  }
}

/** Put a new piece of equipment into a rack. Null when it does not fit there. */
export function addGear(
  plan: Plan,
  rackId: string,
  kind: string,
  at: Pick<Mount, 'u' | 'slot' | 'face'>,
  extra: Partial<Pick<Item, 'entity' | 'entities' | 'gear' | 'services'>> = {},
): { plan: Plan; id: string } | null {
  const rack = itemOf(plan, rackId);
  const def = gearDefOf(kind);
  if (!rack || !def) return null;
  const mount: Mount = { rack: rackId, ...at };
  if (!checkFit(rack, plan.items, kind, mount).ok) return null;
  const id = uid();
  const item: Item = {
    id,
    kind,
    x: rack.x,
    y: rack.y,
    rot: rack.rot,
    w: def.w,
    d: def.d,
    h: def.h,
    mount,
    ...(rack.level ? { level: rack.level } : {}),
    ...extra,
  };
  return { plan: { ...plan, items: [...plan.items, item] }, id };
}

/** Mount an existing item (set down on the floor, say) in a rack. Null when it is not equipment or does not fit. */
export function mountGear(
  plan: Plan,
  itemId: string,
  rackId: string,
  at: Pick<Mount, 'u' | 'slot' | 'face'>,
): Plan | null {
  const it = itemOf(plan, itemId);
  const rack = itemOf(plan, rackId);
  if (!it || !rack || it.id === rackId) return null;
  const mount: Mount = { rack: rackId, ...at };
  if (!checkFit(rack, plan.items, it.kind, mount, it.id).ok) return null;
  return swap(plan, itemId, (i) => ({ ...i, mount }));
}

/** Move a mounted piece to another place in the same rack or in another one. Null when it does not fit (it can always stay where it is). */
export function moveGear(
  plan: Plan,
  itemId: string,
  to: Partial<Pick<Mount, 'rack' | 'u' | 'slot' | 'face'>>,
): Plan | null {
  const it = itemOf(plan, itemId);
  if (!it?.mount) return null;
  const mount: Mount = { ...it.mount, ...to };
  if (to.slot === undefined && 'slot' in to) delete mount.slot;
  const rack = itemOf(plan, mount.rack);
  if (!rack || !checkFit(rack, plan.items, it.kind, mount, it.id).ok) return null;
  return JSON.stringify(mount) === JSON.stringify(it.mount)
    ? plan
    : swap(plan, itemId, (i) => ({ ...i, mount }));
}

/** One U up (`du` 1) or down (-1); the same plan when there is no room. */
export function nudgeGear(plan: Plan, itemId: string, du: number): Plan | null {
  const it = itemOf(plan, itemId);
  if (!it?.mount || it.mount.u === 0) return null;
  return moveGear(plan, itemId, { u: it.mount.u + du });
}

/** Take a piece out of its rack and set it on the floor in front of it (the rack's frame), at the end of a row. */
function freed(plan: Plan, it: Item, k: number): Item {
  const rack = itemOf(plan, it.mount?.rack ?? '');
  const { mount: _m, ...rest } = it;
  if (!rack) return rest;
  const a = (rack.rot * Math.PI) / 180;
  const front = rack.d / 2 + UNMOUNT_OFFSET + it.d / 2;
  const side = (k - 1) * 0.1;
  return {
    ...rest,
    x: Math.round((rack.x - Math.sin(a) * front + Math.cos(a) * side) * 1000) / 1000,
    y: Math.round((rack.y + Math.cos(a) * front + Math.sin(a) * side) * 1000) / 1000,
    rot: rack.rot,
    elev: undefined,
  };
}

/** Unmount one piece: it stays in the plan as a floor piece in front of the rack. */
export function unmountGear(plan: Plan, itemId: string): Plan | null {
  const it = itemOf(plan, itemId);
  if (!it?.mount) return null;
  return swap(plan, itemId, (i) => freed(plan, i, 0));
}

/** Take a piece out of the plan (its rack is untouched). */
export const removeGear = (plan: Plan, itemId: string): Plan | null =>
  itemOf(plan, itemId)?.mount
    ? { ...plan, items: plan.items.filter((i) => i.id !== itemId) }
    : null;

/** Delete a rack and what it holds: `unmount` sets every piece on the floor in front of where it stood, `delete` removes them too. */
export function deleteRack(plan: Plan, rackId: string, mode: 'unmount' | 'delete'): Plan | null {
  if (!itemOf(plan, rackId)) return null;
  const held = mountedIn(plan, rackId);
  const ids = new Set(held.map((i) => i.id));
  const items = plan.items
    .filter((i) => i.id !== rackId && !(mode === 'delete' && ids.has(i.id)))
    .map((i) => (mode === 'unmount' && ids.has(i.id) ? freed(plan, i, held.indexOf(i)) : i));
  return { ...plan, items };
}

/**
 * A copy of a rack with its equipment, offset sideways. The copy drives nothing: no entity, door contact, light entity or serial and asset tag travels (a copy must not drive the
 * same device twice), the labels do. Returns the copy's id.
 */
export function duplicateRack(
  plan: Plan,
  rackId: string,
  dx = 0.8,
): { plan: Plan; id: string } | null {
  const rack = itemOf(plan, rackId);
  if (!rack) return null;
  const a = (rack.rot * Math.PI) / 180;
  const id = uid();
  const copyNotes = (g: Item['gear']) => (g?.label ? { gear: { label: g.label } } : {});
  const { entity: _e, entities: _es, rack: _r, gear: _g, ...baseRack } = rack;
  const copy: Item = {
    ...baseRack,
    id,
    x: Math.round((rack.x + (rack.w + dx) * Math.cos(a)) * 1000) / 1000,
    y: Math.round((rack.y + (rack.w + dx) * Math.sin(a)) * 1000) / 1000,
    ...copyNotes(rack.gear),
    ...lightLook(rack.rack?.light), // the strip's look travels, never its light entity
  };
  const kids = mountedIn(plan, rackId).map<Item>((g) => {
    const { entity: _ge, entities: _ges, gear: _gg, mount, ...rest } = g;
    return { ...rest, id: uid(), mount: { ...mount, rack: id } as Mount, ...copyNotes(g.gear) };
  });
  return { plan: { ...plan, items: [...plan.items, copy, ...kids] }, id };
}

/** Close the gaps of a face. Null when there is nothing to close. */
export function compactRack(
  plan: Plan,
  rackId: string,
  face: Face,
  dir: 'down' | 'up',
): Plan | null {
  const rack = itemOf(plan, rackId);
  if (!rack) return null;
  const moves = compactMoves(rack, plan.items, face, dir);
  if (!moves.size) return null;
  return {
    ...plan,
    items: plan.items.map((i) => {
      const u = moves.get(i.id);
      return u !== undefined && i.mount ? { ...i, mount: { ...i.mount, u } } : i;
    }),
  };
}

/** Place a list of new pieces into free rows (top-down by default) in one go: what the import wizard and "Fill" use. Pieces that do not fit are returned in `left`. */
export function addManyGear(
  plan: Plan,
  rackId: string,
  list: {
    kind: string;
    extra?: Partial<Pick<Item, 'entity' | 'entities' | 'gear' | 'services'>>;
    face?: Face;
    /** Overrides `opts.fromTop` for this piece (a UPS goes to the lowest free rows). */
    fromTop?: boolean;
  }[],
  opts: { fromTop?: boolean } = { fromTop: true },
): { plan: Plan; ids: string[]; left: number[] } {
  let cur = plan;
  const ids: string[] = [];
  const left: number[] = [];
  list.forEach((entry, k) => {
    const rack = itemOf(cur, rackId);
    const at = rack
      ? firstFree(rack, cur.items, entry.kind, {
          fromTop: entry.fromTop ?? opts.fromTop,
          face: entry.face,
        })
      : null;
    const done = at
      ? addGear(cur, rackId, entry.kind, { ...at, face: entry.face }, entry.extra)
      : null;
    if (!done) return void left.push(k);
    cur = done.plan;
    ids.push(done.id);
  });
  return { plan: cur, ids, left };
}
