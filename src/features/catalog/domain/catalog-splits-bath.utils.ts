import type { SplitSpec } from './catalog-split-kit.utils';

// Towels are the only separable objects baked into bath furniture: basins, taps, curtains and hamper lids are part of the fixture.
export const BATH_SPLITS: SplitSpec[] = [
  {
    kind: 'dc_towel_rail_120',
    carcass: {
      kind: 'dc_towel_rail_120_empty',
      label: 'Heated towel rail 50 x 120, empty',
      tags: 'towel rail radiator',
    },
    lift: [
      { kind: 'dc_towel_rail_towel_blue', label: 'Hand towel, blue', parts: [10] },
      { kind: 'dc_towel_rail_towel_cream', label: 'Bath towel, cream', parts: [11] },
    ],
  },
  {
    kind: 'dc_towel_rail_80',
    carcass: {
      kind: 'dc_towel_rail_80_empty',
      label: 'Heated towel rail, short 50 x 80, empty',
      tags: 'towel rail radiator',
    },
    lift: [
      { kind: 'dc_towel_rail_towel_blue', label: 'Hand towel, blue', parts: [7] },
      { kind: 'dc_towel_rail_towel_cream', label: 'Bath towel, cream', parts: [8] },
    ],
  },
  {
    kind: 'dc_towel_ladder',
    carcass: {
      kind: 'dc_towel_ladder_empty',
      label: 'Towel ladder, standing 50 x 35, empty',
      tags: 'towel ladder rack',
    },
    lift: [
      { kind: 'dc_towel_ladder_towel_blue', label: 'Towel, blue', parts: [7] },
      { kind: 'dc_towel_ladder_towel_cream', label: 'Towel, cream', parts: [8] },
    ],
  },
];
