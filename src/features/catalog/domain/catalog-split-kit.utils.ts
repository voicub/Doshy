import type { Category, Def, Part } from './catalog.utils';
import { bounds } from './part-kit.utils';

// Splits a composite piece (a bed with its pillows, a TV bench with its TV) into an empty carcass plus the separate things that were baked into it.
// The legacy kind stays exactly as it is (saved plans keep loading and looking the same); it only gains `legacy: true` and `splitInto`, the recipe the
// "Separate parts" editor command follows (src/features/plan-editor/domain/split-composite.utils.ts). The carcass and the lifted items are derived from the
// legacy parts, never retyped: every lifted part keeps its exact shape and colour, shifted so the item stands on its own base, so a split plan looks identical.

/** A group of legacy parts that becomes a separate item. */
export type Lift = {
  /** New kind id. Lifting the same layout twice (two identical pillows) with the same id reuses the first one; a different layout under one id throws. */
  kind: string;
  label: string;
  /** Indices into the legacy `parts`, or a test on a part. */
  parts: number[] | ((p: Part, i: number) => boolean);
  /** Default: the legacy piece's category. */
  cat?: Category;
  tags?: string;
  /** Offered in the catalog (default: a lifted one-off is `legacy`, hidden from the drawer, kept so a split plan looks the same; the hand made library items in
   *  catalog-items-*.utils.ts are what the drawer offers). */
  offer?: true;
  /** The item inherits the composite's linked Home Assistant entity (a TV lifted off its bench). */
  entity?: true;
  /** The item takes the composite's light (a lamp lifted off a desk). */
  light?: true;
};

export type SplitSpec = {
  /** The legacy kind to split. */
  kind: string;
  /** The empty carcass: every part that is not lifted. Same footprint (w, d); h shrinks to the carcass when the lifted things were the tallest. */
  carcass: { kind: string; label: string; tags?: string; cat?: Category };
  lift: Lift[] | ((d: Def) => Lift[]);
};

const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
const r3 = (n: number) => Math.round(n * 1e3) / 1e3;
const MIN = 0.01; // an item is never thinner than this (a flat sheet still has a size)

const signature = (parts: Part[]) => JSON.stringify(parts);

/** Parts moved so the group's footprint centre is the origin and its lowest point is y = 0 (a wall piece keeps its absolute heights: wall pieces are drawn at their mounting
 *  height and the item's own elevation stays 0); returns the offset that puts it back. */
function recentre(parts: Part[], keepHeight: boolean) {
  const o = bounds(parts);
  const dx = r4((o.x0 + o.x1) / 2);
  const dy = r4((o.z0 + o.z1) / 2);
  const elev = keepHeight ? 0 : r4(o.y0);
  // a group made only of `detail` trims (cushions leaning on a headboard) would vanish on a weak tier once it is an item of its own
  const allDetail = parts.every((p) => p.detail);
  const moved = parts.map(({ detail, ...p }): Part => {
    const spin =
      p.spin?.pivot === undefined ? p.spin : { ...p.spin, pivot: r4(p.spin.pivot - elev) };
    return {
      ...p,
      p: [r4(p.p[0] - dx), r4(p.p[1] - elev), r4(p.p[2] - dy)],
      ...(detail && !allDetail ? { detail } : {}),
      ...(spin ? { spin } : {}),
    };
  });
  const m = bounds(moved);
  const size = {
    w: Math.max(MIN, r3(m.x1 - m.x0)),
    d: Math.max(MIN, r3(m.z1 - m.z0)),
    h: Math.max(MIN, r3(m.y1)),
  };
  return { moved, dx, dy, elev, ...size };
}

/** Applies the specs to a record of defs: returns it with each legacy kind marked and its carcass and lifted items added. Pure; throws on a bad spec so a test catches it. */
export function applySplits(record: Record<string, Def>, specs: SplitSpec[]): Record<string, Def> {
  const out: Record<string, Def> = { ...record };
  const made = new Map<string, string>(); // lifted kind -> signature of its parts
  for (const spec of specs) {
    const old = record[spec.kind];
    if (!old) throw new Error(`split: unknown kind ${spec.kind}`);
    const lifts = typeof spec.lift === 'function' ? spec.lift(old) : spec.lift;
    const taken = new Set<number>();
    const into: NonNullable<Def['splitInto']> = [];
    for (const l of lifts) {
      const idx = Array.isArray(l.parts)
        ? l.parts
        : old.parts.flatMap((p, i) =>
            (l.parts as (p: Part, i: number) => boolean)(p, i) ? [i] : [],
          );
      if (!idx.length) throw new Error(`split ${spec.kind}: ${l.kind} lifts no part`);
      for (const i of idx) {
        if (!old.parts[i]) throw new Error(`split ${spec.kind}: part ${i} does not exist`);
        if (taken.has(i)) throw new Error(`split ${spec.kind}: part ${i} lifted twice`);
        taken.add(i);
      }
      const r = recentre(
        idx.map((i) => old.parts[i]),
        !!old.wall,
      );
      const sig = signature(r.moved);
      const seen = made.get(l.kind);
      if (seen === undefined) {
        made.set(l.kind, sig);
        out[l.kind] = {
          label: l.label,
          brand: old.brand,
          cat: l.cat ?? old.cat,
          w: r.w,
          d: r.d,
          h: r.h,
          parts: r.moved,
          ...(old.wall ? { wall: true as const } : { perch: true as const }),
          ...(l.light && old.light ? { light: { ...old.light, y: r4(old.light.y - r.elev) } } : {}),
          ...(l.tags ? { tags: l.tags } : {}),
          ...(l.offer ? {} : { legacy: true as const }),
        };
      } else if (seen !== sig)
        throw new Error(`split ${spec.kind}: ${l.kind} differs from its first use`);
      into.push({
        kind: l.kind,
        dx: r.dx,
        dy: r.dy,
        ...(r.elev ? { elev: r.elev } : {}),
        ...(l.entity ? { entity: true as const } : {}),
      });
    }
    const left = old.parts.filter((_, i) => !taken.has(i));
    if (!left.length) throw new Error(`split ${spec.kind}: nothing left for the carcass`);
    const top = bounds(left).y1;
    const lightLifted = lifts.some((l) => l.light);
    const { splitInto: _s, legacy: _l, light, ...rest } = old;
    out[spec.carcass.kind] = {
      ...rest,
      label: spec.carcass.label,
      ...(spec.carcass.cat ? { cat: spec.carcass.cat } : {}),
      h: Math.abs(top - old.h) < 0.02 ? old.h : Math.min(old.h, r3(top)),
      parts: left,
      ...(light && !lightLifted ? { light } : {}),
      ...(spec.carcass.tags ? { tags: spec.carcass.tags } : {}),
    };
    out[spec.kind] = {
      ...old,
      legacy: true,
      splitInto: [{ kind: spec.carcass.kind, dx: 0, dy: 0 }, ...into],
    };
  }
  return out;
}
