// Fit checks in U space: does a piece go here, where is the first free slot, what gaps are left, how to close them. Pure; takes the plan's items.
import type { Item } from '@/features/plans/domain/plan.model';
import { gearDefOf, maskOf, rackDefOf, widthFits, type ColMask } from './rack-geometry.utils';
import type { GearSpec, Mount, RackSpec } from './rack.model';

export type Face = 'front' | 'rear';
export type FitWhy = 'unknown' | 'range' | 'width' | 'depth' | 'overlap' | 'side';
export type FitResult = { ok: true } | { ok: false; why: FitWhy; with?: string };

/** Pieces whose depths together leave this much of the rack's depth free may share a U from the front and the rear. */
const DEPTH_SLACK = 0.02;

type Occ = {
  id: string;
  u: number;
  n: number;
  mask: ColMask;
  face: Face;
  depth: number;
  slot: 0 | 1;
};

const faceOf = (m: Pick<Mount, 'face'>): Face => (m.face === 'rear' ? 'rear' : 'front');

/** Every mounted piece of `rackId` that has a gear def, as rows and columns. 0U pieces are included with n = 0. */
function occupants(items: readonly Item[], rackId: string, skip?: string): Occ[] {
  const out: Occ[] = [];
  for (const it of items) {
    if (!it.mount || it.mount.rack !== rackId || it.id === skip) continue;
    const def = gearDefOf(it.kind);
    if (!def) continue;
    out.push({
      id: it.id,
      u: it.mount.u,
      n: def.gear.u,
      mask: maskOf(def.gear, it.mount),
      face: faceOf(it.mount),
      depth: def.d,
      slot: it.mount.slot === 1 ? 1 : 0,
    });
  }
  return out;
}

const rowsOverlap = (a: Occ, b: { u: number; n: number }) => a.u < b.u + b.n && b.u < a.u + a.n;

/** Pieces at the same height on opposite faces can only share a U when both fit in the rack's depth together. */
const clashes = (a: Occ, b: Occ, spec: RackSpec): boolean => {
  if (!rowsOverlap(a, b) || !(a.mask & b.mask)) return false;
  return a.face === b.face || a.depth + b.depth > spec.depth + DEPTH_SLACK;
};

/** Can this kind go at `mount` in `rack`? `skip` = the item itself when it is being moved. */
export function checkFit(
  rack: Item,
  items: readonly Item[],
  kind: string,
  mount: Mount,
  skip?: string,
): FitResult {
  const rdef = rackDefOf(rack.kind);
  const gdef = gearDefOf(kind);
  if (!rdef || !gdef) return { ok: false, why: 'unknown' };
  const spec = rdef.rack;
  const g: GearSpec = gdef.gear;
  if (!widthFits(spec.width, g.width)) return { ok: false, why: 'width' };
  if (gdef.d > spec.depth + DEPTH_SLACK + (spec.doors?.rear ? 0 : 0.1))
    return { ok: false, why: 'depth' };
  const face = faceOf(mount);
  const mine: Occ = {
    id: '',
    u: mount.u,
    n: g.u,
    mask: maskOf(g, mount),
    face,
    depth: gdef.d,
    slot: mount.slot === 1 ? 1 : 0,
  };
  if (g.u === 0) {
    // a vertical PDU: one per side and face, no U rows
    if (mount.u !== 0) return { ok: false, why: 'range' };
    const other = occupants(items, rack.id, skip).find(
      (o) => o.n === 0 && o.face === face && o.slot === mine.slot,
    );
    return other ? { ok: false, why: 'side', with: other.id } : { ok: true };
  }
  if (!Number.isInteger(mount.u) || mount.u < 1 || mount.u + g.u - 1 > spec.u)
    return { ok: false, why: 'range' };
  const hit = occupants(items, rack.id, skip).find((o) => o.n > 0 && clashes(o, mine, spec));
  return hit ? { ok: false, why: 'overlap', with: hit.id } : { ok: true };
}

/** First free place for a kind, from the top (what a new rack is usually filled like) or from the bottom. Half pieces try the left half first. */
export function firstFree(
  rack: Item,
  items: readonly Item[],
  kind: string,
  opts: { fromTop?: boolean; face?: Face } = {},
): Pick<Mount, 'u' | 'slot'> | null {
  const rdef = rackDefOf(rack.kind);
  const g = gearDefOf(kind)?.gear;
  if (!rdef || !g) return null;
  const face = opts.face ?? 'front';
  if (g.u === 0) {
    for (const slot of [0, 1] as const)
      if (checkFit(rack, items, kind, { rack: rack.id, u: 0, face, slot }).ok)
        return { u: 0, slot };
    return null;
  }
  const cap = rdef.rack.u;
  const rows = Array.from({ length: Math.max(0, cap - g.u + 1) }, (_, i) =>
    opts.fromTop ? cap - g.u + 1 - i : i + 1,
  );
  const slots: (0 | 1 | undefined)[] = g.width === 'half' ? [0, 1] : [undefined];
  for (const u of rows)
    for (const slot of slots) {
      const mount: Mount = { rack: rack.id, u, face, ...(slot === undefined ? {} : { slot }) };
      if (checkFit(rack, items, kind, mount).ok) return slot === undefined ? { u } : { u, slot };
    }
  return null;
}

/** A run of free rows on one face: `mask` 3 = the whole width is free, 1 or 2 = only that half. */
export type Gap = { u: number; n: number; mask: ColMask };

/** The free runs of a face (what the panel draws as dashed "+" slots), bottom to top. Runs of full width first split off the half-only ones. */
export function freeGaps(rack: Item, items: readonly Item[], face: Face = 'front'): Gap[] {
  const rdef = rackDefOf(rack.kind);
  if (!rdef) return [];
  const spec = rdef.rack;
  const occ = occupants(items, rack.id).filter((o) => o.n > 0 && o.face === face);
  const rows: number[] = [];
  for (let u = 1; u <= spec.u; u++) {
    let free = 3;
    for (const o of occ) if (u >= o.u && u < o.u + o.n) free &= ~o.mask;
    rows.push(free);
  }
  const gaps: Gap[] = [];
  let start = 0;
  for (let i = 1; i <= rows.length; i++) {
    if (i < rows.length && rows[i] === rows[start]) continue;
    const mask = rows[start] as 0 | ColMask;
    if (mask) gaps.push({ u: start + 1, n: i - start, mask });
    start = i;
  }
  return gaps;
}

/** Used rows, free rows and the highest occupied row of a face (0U pieces take none). */
export function usedRows(
  rack: Item,
  items: readonly Item[],
): { used: number; free: number; cap: number } {
  const rdef = rackDefOf(rack.kind);
  const cap = rdef?.rack.u ?? 0;
  const taken = new Set<number>();
  for (const o of occupants(items, rack.id)) for (let u = o.u; u < o.u + o.n; u++) taken.add(u);
  return { used: taken.size, free: Math.max(0, cap - taken.size), cap };
}

/** The new `u` for every piece of a face once the gaps are closed, keeping their order (`down` packs to the bottom, `up` to the top). Pieces that share rows stay together as one block. */
export function compactMoves(
  rack: Item,
  items: readonly Item[],
  face: Face,
  dir: 'down' | 'up',
): Map<string, number> {
  const cap = rackDefOf(rack.kind)?.rack.u ?? 0;
  const occ = occupants(items, rack.id)
    .filter((o) => o.n > 0 && o.face === face)
    .sort((a, b) => a.u - b.u);
  const blocks: { from: number; to: number; members: Occ[] }[] = [];
  for (const o of occ) {
    const last = blocks.at(-1);
    if (last && o.u <= last.to) {
      last.to = Math.max(last.to, o.u + o.n - 1);
      last.members.push(o);
    } else blocks.push({ from: o.u, to: o.u + o.n - 1, members: [o] });
  }
  const moves = new Map<string, number>();
  let cursor = dir === 'down' ? 1 : cap;
  const ordered = dir === 'down' ? blocks : [...blocks].reverse();
  for (const b of ordered) {
    const height = b.to - b.from + 1;
    const start = dir === 'down' ? cursor : cursor - height + 1;
    for (const m of b.members)
      if (m.u - b.from + start !== m.u) moves.set(m.id, m.u - b.from + start);
    cursor = dir === 'down' ? cursor + height : cursor - height;
  }
  return moves;
}
