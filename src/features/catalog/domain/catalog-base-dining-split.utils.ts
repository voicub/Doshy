import type { Def } from './catalog.utils';
import { applySplits, type SplitSpec } from './catalog-split-kit.utils';
import { OFFICE_BASE_SPLITS } from './catalog-splits-office.utils';
import { b, RUBBER } from './parts-kit.utils';

// "Separate parts" recipes for the IKEA-style kitchen kinds in catalog-base-dining.utils.ts: the sink unit's steel sink and tap, and the loose kettle, toaster
// and mugs. The other kitchen kinds there (base_cabinet, tall_cabinet, fridge, stove, washer, trash_bin) carry nothing separable: a cooker or washer is
// itself the appliance. Part indices are asserted by the test (legacy part counts).

const COUNTER_TOP = 0.885; // sink-side parts sit above the worktop surface, drawer fronts and handles below it

const SINK_SPLIT: SplitSpec = {
  kind: 'sink_unit',
  carcass: {
    kind: 'sink_unit_plain',
    label: 'Kitchen base unit, 1.2 m, plain worktop',
    tags: 'base cabinet drawers kitchen worktop',
  },
  lift: [
    {
      kind: 'kitchen_sink_steel_tap',
      label: 'Steel sink with drainer and tap',
      tags: 'sink faucet tap basin drainer kitchen',
      // bowl, drainer grooves, drain, tap, lever and sponge: everything above the worktop except the worktop itself (index 2)
      parts: (p, i) => i > 2 && p.p[1] > COUNTER_TOP,
      offer: true,
    },
  ],
};

// kettle 0-3, 13-15; toaster 4-7, 16, 17 (its cord); terracotta mug 8, 9, 12 (coffee); blue mug 10, 11
const KETTLE_LIFTS: SplitSpec['lift'] = [
  {
    kind: 'kettle_steel_black',
    label: 'Steel kettle with base',
    tags: 'kettle water boiler tea kitchen',
    parts: [0, 1, 2, 3, 13, 14, 15],
    offer: true,
  },
  {
    kind: 'toaster_steel',
    label: 'Steel toaster',
    tags: 'toaster bread breakfast kitchen',
    parts: [4, 5, 6, 7, 16, 17],
    offer: true,
  },
  {
    kind: 'mug_terracotta',
    label: 'Terracotta mug with coffee',
    tags: 'mug cup coffee tea kitchen',
    parts: [8, 9, 12],
    offer: true,
  },
  {
    kind: 'mug_blue',
    label: 'Blue mug',
    tags: 'mug cup tea kitchen',
    parts: [10, 11],
    offer: true,
  },
];

/** Nothing of the kettle set is left once its things are lifted, so its carcass is a thin non-slip worktop mat (a real piece that tidies the counter). */
const MAT_H = 0.006;

export function splitDining(base: Record<string, Def>): Record<string, Def> {
  const set = base.kettle_set;
  const withMat: Def = {
    ...set,
    parts: [
      ...set.parts,
      b(0, MAT_H / 2, 0, set.w, MAT_H, set.d, '#2a2c30', { ...RUBBER, bevel: 0.002 }),
    ],
  };
  // split a copy that carries the mat so applySplits has a carcass, then put the untouched legacy kind back
  const kettle = applySplits({ kettle_set: withMat }, [
    {
      kind: 'kettle_set',
      carcass: {
        kind: 'kettle_mat',
        label: 'Worktop mat',
        tags: 'mat worktop tray non-slip kitchen',
      },
      lift: KETTLE_LIFTS,
    },
  ]);
  const out = applySplits(base, [SINK_SPLIT, ...OFFICE_BASE_SPLITS]);
  return {
    ...out,
    ...kettle,
    kettle_mat: { ...kettle.kettle_mat, perch: true },
    kettle_set: { ...set, legacy: true, splitInto: kettle.kettle_set.splitInto },
  };
}
