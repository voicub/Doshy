import type { Def } from './catalog.utils';
import { applySplits, type SplitSpec } from './catalog-split-kit.utils';

// The two KALLSÖ hall composites of the owner's plan, `lv_hall_bench` (bench, shoe shelves, grey drawer unit, three seat pads, shoes) and `lv_coat_wall` (a pair of hat
// racks and two coats), separate in ONE step into every piece they are made of. Part indices refer to the legacy `parts` (the builders in catalog-kallso.utils.ts):
// hall bench: seat 0, aprons 1-2, legs 3-6, shelves 7-18, gussets 19-20, drawer unit 21-23, pads 24-26, shoes 27-28; coat wall: rack 0-17, rack 18-35, coats 36-37.
//
// Two rounds, because a carcass of the first round is what already separated plans hold (`lv_hall_bench_empty`, `lv_coat_wall_empty`: their ids and parts never change):
//  1. the first round is the recipe as it shipped: the loose things come off (pads, shoes, coats), the rest is the empty carcass;
//  2. the second round separates that carcass into its pieces (bench frame, shoe shelves, drawer unit; rack and rack), so it is a legacy piece with its own recipe too;
//  3. `flatten` folds the two rounds into one recipe on the composite, so "Separate parts" gives the final pieces at once and the plan looks identical.

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

const FIRST_ROUND: SplitSpec[] = [
  {
    kind: 'lv_hall_bench',
    carcass: {
      kind: 'lv_hall_bench_empty',
      label: 'KALLSO bench with shoe storage and grey drawer unit, empty',
      tags: 'hall bench',
    },
    lift: [
      { kind: 'lv_hall_bench_pad_a', label: 'Bench pad, green', parts: [24], tags: 'cushion pad' },
      { kind: 'lv_hall_bench_pad_b', label: 'Bench pad, green', parts: [25], tags: 'cushion pad' },
      { kind: 'lv_hall_bench_pad_c', label: 'Bench pad, green', parts: [26], tags: 'cushion pad' },
      { kind: 'lv_hall_bench_shoe', label: 'Shoe, black', parts: [27], tags: 'shoes' },
      { kind: 'lv_hall_bench_shoe', label: 'Shoe, black', parts: [28] },
    ],
  },
  {
    kind: 'lv_coat_wall',
    carcass: {
      kind: 'lv_coat_wall_empty',
      label: 'KALLSO hat racks, pair, empty',
      tags: 'coat rack hooks',
    },
    lift: [
      {
        kind: 'lv_coat_wall_coat_green',
        label: 'Coat, dark green',
        parts: [36],
        tags: 'coat jacket',
      },
      { kind: 'lv_coat_wall_coat_navy', label: 'Coat, navy', parts: [37], tags: 'coat jacket' },
    ],
  },
];

const SECOND_ROUND: SplitSpec[] = [
  {
    kind: 'lv_hall_bench_empty',
    // the frame is the hall's own low bench (seat at 53.8 cm, see kallsoBench): a hidden remnant, the drawer offers `lv_kallso_bench_frame` at the real 56 cm
    carcass: {
      kind: 'lv_hall_bench_frame',
      label: 'KALLSÖ bench seat and frame, hall height, no shoe shelves',
      tags: 'kallso kallsö hall entryway bench pine grey seat frame',
      fit: true,
      hidden: true,
    },
    lift: [
      {
        kind: 'lv_hall_bench_shelves',
        label: 'KALLSÖ bench shoe shelves, two tiers, hall height',
        parts: range(7, 18),
        floor: true,
        tags: 'kallso shoe shelves',
      },
      {
        kind: 'lv_hall_drawer_unit_grey',
        label: 'Grey drawer unit, one wide drawer 50 x 40 cm',
        brand: 'Generic',
        parts: [21, 22, 23],
        offer: true,
        floor: true,
        tags: 'grey drawer unit chest storage hall entryway bedside one drawer',
      },
    ],
  },
  {
    kind: 'lv_coat_wall_empty',
    // two identical racks: one is the carcass, the other a lift of the same kind, so both are the same hidden piece
    carcass: {
      kind: 'lv_coat_wall_rack',
      label: 'KALLSÖ hat rack, 74 cm',
      tags: 'kallso kallsö hall entryway hat coat rack hooks rail shelf wall',
      fit: true,
      hidden: true,
    },
    lift: [
      {
        kind: 'lv_coat_wall_rack',
        label: 'KALLSÖ hat rack, 74 cm',
        parts: range(18, 35),
        tags: 'kallso kallsö hall entryway hat coat rack hooks rail shelf wall',
      },
    ],
  },
];

/** Folds `kind`'s first entry (a carcass that has its own recipe) into the recipe: its pieces take its place, offsets added (the carcass is centred on the composite). */
function flatten(record: Record<string, Def>, kind: string): Def {
  const old = record[kind];
  const [head, ...rest] = old.splitInto ?? [];
  const inner = record[head?.kind]?.splitInto;
  if (!inner) throw new Error(`split ${kind}: ${head?.kind} has no recipe to fold in`);
  if (head.rot || head.entity || inner.some((s) => s.rot || s.entity))
    throw new Error(`split ${kind}: turned or entity entries cannot be folded`);
  const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
  const folded = inner.map((s) => {
    const elev = r4((head.elev ?? 0) + (s.elev ?? 0));
    return {
      kind: s.kind,
      dx: r4(head.dx + s.dx),
      dy: r4(head.dy + s.dy),
      ...(elev ? { elev } : {}),
    };
  });
  return { ...old, splitInto: [...folded, ...rest] };
}

/** The KALLSÖ hall composites separated into their pieces; every other kind passes through. */
export function separateKallso(record: Record<string, Def>): Record<string, Def> {
  const out = applySplits(applySplits(record, FIRST_ROUND), SECOND_ROUND);
  for (const kind of FIRST_ROUND.map((s) => s.kind)) out[kind] = flatten(out, kind);
  return out;
}
