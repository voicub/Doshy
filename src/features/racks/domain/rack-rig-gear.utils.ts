// The slice of a plan the 3D rig of one rack reads: its mounted pieces as a flat, ordered list, and a signature of it. The signature changes only when something the picture
// depends on changes (a piece added, moved, swapped or relinked), never on a Home Assistant poll, so the rig's geometry is built once per change. Pure.
import type { Item } from '@/features/plans/domain/plan.model';
import type { Mount } from './rack.model';

/** One mounted piece as the rig sees it. `mount` is always set. */
export type RigGear = {
  id: string;
  kind: string;
  mount: Mount;
  entity?: string;
  entities?: string[];
  /** The status entities of its services: a stopped one turns the LED amber. */
  services?: { entity?: string }[];
};

const order = (a: Item, b: Item): number => (a.mount?.u || 99) - (b.mount?.u || 99);

/** The pieces mounted in `rackId`, lowest row first (0U pieces last): the same order as `mountedIn` (rack-ops.utils.ts). The index of a piece here is its index in every rig array. */
export function rigGearOf(items: readonly Item[], rackId: string): RigGear[] {
  return items
    .filter((i) => i.mount?.rack === rackId)
    .sort(order)
    .map((i) => ({
      id: i.id,
      kind: i.kind,
      mount: i.mount as Mount,
      ...(i.entity ? { entity: i.entity } : {}),
      ...(i.entities?.length ? { entities: i.entities } : {}),
      ...(i.services?.some((s) => s.entity)
        ? { services: i.services.map((s) => ({ ...(s.entity ? { entity: s.entity } : {}) })) }
        : {}),
    }));
}

export const rigGearSig = (gear: readonly RigGear[]): string =>
  gear
    .map(
      (g) =>
        `${g.id}:${g.kind}:${g.mount.u}:${g.mount.face ?? 'front'}:${g.mount.slot ?? 0}:${g.entity ?? ''}:${g.entities?.join(',') ?? ''}:${g.services?.map((s) => s.entity ?? '').join(',') ?? ''}`,
    )
    .join('|');

// A plan commit makes a new `items` array and nothing else does: one signature per (array, rack) is computed once, however many store updates ask for it.
const memo = new WeakMap<readonly Item[], Map<string, string>>();

/** `rigGearSig(rigGearOf(items, rackId))`, remembered per items array: cheap to call from a store selector on every update. */
export function rigSigOf(items: readonly Item[], rackId: string): string {
  let byRack = memo.get(items);
  if (!byRack) memo.set(items, (byRack = new Map()));
  let sig = byRack.get(rackId);
  if (sig === undefined) byRack.set(rackId, (sig = rigGearSig(rigGearOf(items, rackId))));
  return sig;
}
