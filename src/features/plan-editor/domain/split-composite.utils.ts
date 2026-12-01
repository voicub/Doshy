import { CATALOG, type Def } from '@/features/catalog/domain/catalog.utils';
import { uid } from '@/core/utils/uid.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';

const DEG = Math.PI / 180;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Can this kind be separated into an empty carcass plus its parts (a legacy composite with a `splitInto` recipe)? */
export const canSeparate = (kind: string): boolean => !!CATALOG[kind]?.splitInto?.length;

type Part = NonNullable<Def['splitInto']>[number];

/** One part of the recipe as a plan item standing where it stood inside `it`, scaled with the item when it was resized. */
function partItem(
  it: Item,
  from: Def,
  part: Part,
  first: boolean,
  carriesEntity: boolean,
): Item | null {
  const def = CATALOG[part.kind];
  if (!def) return null;
  const kx = it.w / from.w;
  const kz = it.d / from.d;
  const ky = it.h / from.h;
  const lx = part.dx * kx;
  const lz = part.dy * kz;
  const c = Math.cos(it.rot * DEG);
  const s = Math.sin(it.rot * DEG);
  const elev = Math.max(0, r3((it.elev ?? 0) + (part.elev ?? 0) * ky)); // a part sunk a hair into its base never goes below the floor
  const { entity: _entity, params: _params, ...rest } = it;
  return {
    ...rest,
    // the carcass keeps the id so the selection, notes and flows that point at the piece still do
    id: first ? it.id : uid(),
    kind: part.kind,
    // a piece turned `rot` degrees clockwise carries the offset of its parts round with it
    x: r3(it.x + lx * c - lz * s),
    y: r3(it.y + lx * s + lz * c),
    rot: (((it.rot + (part.rot ?? 0)) % 360) + 360) % 360,
    w: r3(def.w * kx),
    d: r3(def.d * kz),
    h: r3(def.h * ky),
    elev: elev || undefined,
    ...(carriesEntity && it.entity ? { entity: it.entity } : {}),
  };
}

/**
 * Replace one item by what its legacy kind separates into (src/features/catalog/domain/catalog.utils.ts `splitInto`): the empty carcass in the same place
 * with the same id, and each part at the spot it occupied, so the piece looks the same. The finish and lock carry over to every part; the linked entity goes to
 * the part flagged `entity` (else the carcass). Returns null when the item is missing or has no recipe.
 */
export function splitComposite(plan: Plan, itemId: string): Plan | null {
  const it = plan.items.find((i) => i.id === itemId);
  const from = it && CATALOG[it.kind];
  const parts = from?.splitInto;
  if (!it || !from || !parts?.length) return null;
  const flagged = parts.some((p) => p.entity);
  const items = parts.flatMap((p, i) => {
    const out = partItem(it, from, p, i === 0, flagged ? !!p.entity : i === 0);
    return out ? [out] : [];
  });
  if (!items.length) return null;
  return { ...plan, items: plan.items.flatMap((o) => (o.id === itemId ? items : [o])) };
}

/** Separate every legacy composite in the plan; `count` is how many were replaced. */
export function splitAllComposites(plan: Plan): { plan: Plan; count: number } {
  const ids = plan.items.filter((i) => canSeparate(i.kind)).map((i) => i.id);
  let next = plan;
  let count = 0;
  for (const id of ids) {
    const done = splitComposite(next, id);
    if (done) {
      next = done;
      count += 1;
    }
  }
  return { plan: next, count };
}
