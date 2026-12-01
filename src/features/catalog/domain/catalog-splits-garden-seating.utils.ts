import type { SplitSpec } from './catalog-split-kit.utils';
import { each as L } from './catalog-splits-outdoor-kit.utils';

// Garden lounge and dining sets with their cushions, pads, towels and table things baked in. Part indices refer to the legacy kind's `parts`
// (src/features/garden/domain/garden/furniture*.utils.ts). L lifts each listed part as its own item (see catalog-splits-outdoor-kit.utils.ts).

export const GARDEN_SEATING_SPLITS: SplitSpec[] = [
  {
    kind: 'gd_lounge_corner',
    carcass: {
      kind: 'gd_lounge_corner_empty',
      label: 'Lounge corner set 2.6 x 2.6 m, empty',
      tags: 'outdoor sofa corner lounge frame',
    },
    lift: [
      ...L('gd_lounge_corner_seat_sq', 'Seat cushion, cream 64 x 64', 12),
      ...L('gd_lounge_corner_seat_long', 'Seat cushion, cream 80 x 64', 13, 14),
      ...L('gd_lounge_corner_seat_side', 'Seat cushion, cream 64 x 80', 15, 16),
      ...L('gd_lounge_corner_back_sq', 'Back cushion, cream 64', 17),
      ...L('gd_lounge_corner_back_long', 'Back cushion, cream 80', 18, 19),
      ...L('gd_lounge_corner_back_side', 'Back cushion, cream 80 side', 20, 21),
      ...L('gd_lounge_corner_pillow_rust', 'Scatter cushion, rust', 22),
      ...L('gd_lounge_corner_pillow_sage', 'Scatter cushion, sage', 23),
      ...L('gd_lounge_corner_pillow_mustard', 'Scatter cushion, mustard', 24),
    ],
  },
  {
    kind: 'gd_lounge_sofa_set',
    carcass: {
      kind: 'gd_lounge_sofa_set_empty',
      label: 'Lounge set: 2-seat sofa, 2 armchairs, table, empty',
      tags: 'outdoor sofa armchair lounge frame',
    },
    lift: [
      ...L('gd_lounge_set_rug', 'Outdoor rug, sand 240 x 140', 0),
      ...L('gd_lounge_set_sofa_seat', 'Sofa seat cushion, cream', 9, 10),
      ...L('gd_lounge_set_sofa_back', 'Sofa back cushion, cream', 11, 12),
      ...L('gd_lounge_set_chair_seat', 'Armchair seat cushion, cream', 21, 31),
      ...L('gd_lounge_set_chair_back', 'Armchair back cushion, cream', 22, 32),
      ...L('gd_lounge_set_pillow_rust', 'Scatter cushion, rust', 33),
      ...L('gd_lounge_set_pillow_sage', 'Scatter cushion, sage', 34),
      ...L('gd_lounge_set_bowl', 'Terracotta bowl', 41),
      ...L('gd_lounge_set_dish', 'White dish', 42),
    ],
  },
  {
    kind: 'gd_daybed_canopy',
    carcass: {
      kind: 'gd_daybed_canopy_empty',
      label: 'Daybed with canopy 2.2 x 1.4 m, empty',
      tags: 'outdoor daybed canopy frame',
    },
    lift: [
      ...L('gd_daybed_canopy_mattress', 'Daybed mattress, cream 190 x 110', 7),
      ...L('gd_daybed_canopy_back', 'Back cushion, sand 58 x 40', 8, 9, 10),
      ...L('gd_daybed_canopy_bolster', 'Bolster, cream', 11, 12),
      ...L('gd_daybed_canopy_pillow_rust', 'Scatter cushion, rust', 13),
      ...L('gd_daybed_canopy_pillow_sage', 'Scatter cushion, sage', 14),
    ],
  },
  {
    kind: 'gd_daybed_round',
    carcass: {
      kind: 'gd_daybed_round_empty',
      label: 'Round daybed with canopy hood 2.0 m, empty',
      tags: 'outdoor daybed round canopy frame',
    },
    lift: [
      ...L('gd_daybed_round_mattress', 'Round daybed mattress, cream 170', 9),
      ...L('gd_daybed_round_cushion_sage', 'Back cushion, sage 40 x 30', 19, 21),
      ...L('gd_daybed_round_cushion_sand', 'Back cushion, sand 40 x 30', 20),
    ],
  },
  {
    kind: 'gd_lounger_pair',
    carcass: {
      kind: 'gd_lounger_pair_empty',
      label: 'Sun loungers, pair with side table 1.9 m, empty',
      tags: 'sun lounger frame side table',
    },
    lift: [
      ...L('gd_lounger_pad', 'Lounger seat pad, cream', 10, 23),
      ...L('gd_lounger_back_pad', 'Lounger back pad, cream', 11, 24),
      ...L('gd_lounger_towel', 'Beach towel, white', 12, 25),
      ...L('gd_lounger_glass', 'Drinking glass', 29),
      ...L('gd_lounger_pot', 'Small terracotta pot', 30),
    ],
  },
  {
    kind: 'gd_lounger_rattan_canopy',
    carcass: {
      kind: 'gd_lounger_rattan_canopy_empty',
      label: 'Rattan lounger with canopy 1.0 x 2.0 m, empty',
      tags: 'sun lounger canopy rattan frame',
    },
    lift: [
      ...L('gd_lounger_rattan_pad', 'Lounger seat pad, cream', 6),
      ...L('gd_lounger_rattan_back', 'Lounger back cushion, cream', 8),
      ...L('gd_lounger_rattan_pillow', 'Head pillow, sand', 9),
    ],
  },
  {
    kind: 'gd_egg_chair_stand',
    carcass: {
      kind: 'gd_egg_chair_stand_empty',
      label: 'Hanging egg chair with stand, empty',
      tags: 'hanging chair egg frame',
    },
    lift: [
      ...L('gd_egg_chair_seat', 'Egg chair seat cushion, mustard', 9),
      ...L('gd_egg_chair_pillow', 'Egg chair pillow, light blue', 10),
    ],
  },
  {
    kind: 'gd_porch_swing_seat',
    carcass: {
      kind: 'gd_porch_swing_seat_empty',
      label: 'Porch swing seat with stand 2.1 m, empty',
      tags: 'porch swing bench frame',
    },
    lift: [
      ...L('gd_porch_swing_seat_pad', 'Swing seat pad, blue', 22),
      ...L('gd_porch_swing_back_pad', 'Swing back pad, blue', 23),
      ...L('gd_porch_swing_pillow_cream', 'Scatter cushion, cream', 24),
      ...L('gd_porch_swing_pillow_mustard', 'Scatter cushion, mustard', 25),
    ],
  },
  {
    kind: 'gd_dining_round_4',
    carcass: {
      kind: 'gd_dining_round_4_empty',
      label: 'Round dining set, 4 seats 2.0 m, empty',
      tags: 'outdoor dining table chairs frame',
    },
    lift: [
      ...L('gd_dining_round_pad_ns', 'Chair pad, cream 38 x 36', 14, 24),
      ...L('gd_dining_round_pad_ew', 'Chair pad, cream 36 x 38', 34, 44),
    ],
  },
  {
    kind: 'gd_dining_rect_6',
    carcass: {
      kind: 'gd_dining_rect_6_empty',
      label: 'Dining set, 6 seats 2.4 m, empty',
      tags: 'outdoor dining table chairs frame',
    },
    lift: [
      ...L('gd_dining_rect_pad_ns', 'Chair pad, cream 38 x 36', 15, 25, 35, 45),
      ...L('gd_dining_rect_pad_ew', 'Chair pad, cream 36 x 38', 55, 65),
    ],
  },
  {
    kind: 'gd_dining_bench_6',
    carcass: {
      kind: 'gd_dining_bench_6_empty',
      label: 'Table with 2 benches, 6 seats 1.8 m, empty',
      tags: 'picnic bench table frame',
    },
    lift: [
      ...L('gd_dining_bench_runner', 'Table runner, terracotta', 16),
      ...L('gd_dining_bench_pot', 'Mustard pot', 17, 18),
    ],
  },
  {
    kind: 'gd_dining_bench_8',
    carcass: {
      kind: 'gd_dining_bench_8_empty',
      label: 'Long table with 2 benches, 8 seats 2.4 m, empty',
      tags: 'picnic bench table frame',
    },
    lift: [
      ...L('gd_dining_bench_runner_long', 'Table runner, terracotta, long', 16),
      ...L('gd_dining_bench_pot', 'Mustard pot', 17, 18, 19),
    ],
  },
  {
    kind: 'gd_bistro_set',
    carcass: {
      kind: 'gd_bistro_set_empty',
      label: 'Bistro set, table and 2 chairs, empty',
      tags: 'bistro table chairs frame',
    },
    lift: [...L('gd_bistro_pad', 'Chair pad, cream 38 x 36', 12, 22)],
  },
];
