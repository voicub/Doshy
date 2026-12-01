import type { Lift, SplitSpec } from './catalog-split-kit.utils';
import { GARAGE_SPLITS } from './catalog-splits-garage.utils';
import { GARDEN_OBJECT_SPLITS } from './catalog-splits-garden-objects.utils';
import { GARDEN_SEATING_SPLITS } from './catalog-splits-garden-seating.utils';
import { each, group, span } from './catalog-splits-outdoor-kit.utils';

// Outdoor pieces (catalog-outdoor.utils.ts, catalog-outdoor-furniture.utils.ts, catalog-outdoor-basic.utils.ts) and Christmas pieces with loose things baked in.
// Part indices refer to the legacy kind's `parts`.

/** Vegetable rows of a raised bed: lettuce (alternating greens) and a staked tomato with its plant label; `first` is the first lettuce part, rows are 6 parts apart. */
function bedRows(first: number, rows: number, labelFirst: number): Lift[] {
  return Array.from({ length: rows }, (_, k) => {
    const at = first + k * 6;
    return [
      group(`out_raised_bed_lettuce_${k % 2 ? 'b' : 'a'}`, 'Lettuce, two heads', at, at + 1),
      group(
        'out_raised_bed_tomato',
        'Staked tomato with label',
        at + 2,
        at + 3,
        at + 4,
        at + 5,
        labelFirst + k,
      ),
    ];
  }).flat();
}

// OUTDOOR: catalog-outdoor.utils.ts (with catalog-outdoor-furniture.utils.ts)
export const OUTDOOR_FILE_SPLITS: SplitSpec[] = [
  {
    kind: 'out_table_set_4',
    carcass: {
      kind: 'out_table_set_4_empty',
      label: 'Outdoor table with 4 chairs, empty',
      tags: 'garden dining table chairs frame',
    },
    lift: each('out_table_set_pad', 'Chair seat pad, cream', 12, 22, 32, 42),
  },
  {
    kind: 'out_table_set_6',
    carcass: {
      kind: 'out_table_set_6_empty',
      label: 'Outdoor table with 6 chairs, empty',
      tags: 'garden dining table chairs frame',
    },
    lift: each('out_table_set_pad', 'Chair seat pad, cream', 12, 22, 32, 42, 52, 62),
  },
  {
    kind: 'out_lounger',
    carcass: {
      kind: 'out_lounger_empty',
      label: 'Sun lounger, empty',
      tags: 'sunbed lounger frame',
    },
    lift: [
      group('out_lounger_pad', 'Lounger seat pad, cream', 10, 13, 14, 15),
      group('out_lounger_back_pad', 'Lounger back pad, cream', 11),
      group('out_lounger_pillow', 'Head pillow, white', 12),
    ],
  },
  {
    kind: 'out_hammock',
    carcass: { kind: 'out_hammock_empty', label: 'Hammock with stand, empty' },
    lift: [group('out_hammock_pillow', 'Pillow, cream 40 x 40', 11)],
  },
  {
    kind: 'out_dog_kennel',
    carcass: { kind: 'out_dog_kennel_empty', label: 'Dog kennel 0.8 x 1.0 m, empty' },
    lift: [group('out_dog_kennel_bowl', 'Dog bowl, red', 12, 13)],
  },
  {
    kind: 'out_sandpit',
    carcass: { kind: 'out_sandpit_empty', label: 'Sandpit 1.2 m, empty' },
    lift: [
      group('out_sandpit_bucket', 'Sand bucket, red', 8, 9),
      group('out_sandpit_spade', 'Sand spade, blue', 10, 12),
    ],
  },
  {
    kind: 'out_clothes_rotary',
    carcass: {
      kind: 'out_clothes_rotary_empty',
      label: 'Rotary clothes dryer 2 m, empty',
      tags: 'washing line dryer',
    },
    lift: [
      group('out_clothes_rotary_cloth_blue', 'Washing, blue cloth with pegs', 17, 25, 26),
      group('out_clothes_rotary_cloth_yellow', 'Washing, yellow cloth', 18),
      group('out_clothes_rotary_cloth_red', 'Washing, red cloth', 19),
    ],
  },
  {
    kind: 'out_clothes_line',
    carcass: {
      kind: 'out_clothes_line_empty',
      label: 'Clothes line between posts 3 m, empty',
      tags: 'washing line',
    },
    lift: [
      group('out_clothes_line_sheet', 'Sheet with pegs, cream', 6, 12, 13),
      group('out_clothes_line_towel', 'Towel with pegs, blue', 7, 14, 15),
      group('out_clothes_line_cloth_red', 'Cloth with peg, red', 8, 16),
      group('out_clothes_line_cloth_yellow', 'Cloth with peg, yellow', 9, 17),
    ],
  },
  {
    kind: 'out_greenhouse',
    carcass: {
      kind: 'out_greenhouse_empty',
      label: 'Greenhouse 2.5 x 3.5 m, empty',
      tags: 'greenhouse glasshouse',
    },
    lift: [
      group('out_greenhouse_seedling_a', 'Seedling tray with plant', 48, 57),
      group('out_greenhouse_seedling_b', 'Seedling tray with plant', 49, 58),
      group('out_greenhouse_seedling_a', 'Seedling tray with plant', 50, 59),
      group('out_greenhouse_seedling_a', 'Seedling tray with plant', 51, 60),
      group('out_greenhouse_seedling_b', 'Seedling tray with plant', 52, 61),
      group('out_greenhouse_seedling_a', 'Seedling tray with plant', 53, 62),
      group('out_greenhouse_potted_plant', 'Potted tomato plant', 54, 55, 56),
    ],
  },
  {
    kind: 'out_raised_bed_large',
    carcass: { kind: 'out_raised_bed_large_empty', label: 'Raised bed 1.2 x 2.4 m, empty' },
    lift: bedRows(13, 5, 51),
  },
  {
    kind: 'out_raised_bed_small',
    carcass: { kind: 'out_raised_bed_small_empty', label: 'Raised bed 0.8 x 0.8 m, empty' },
    lift: bedRows(13, 2, 33),
  },
  {
    kind: 'out_compost_bin',
    carcass: { kind: 'out_compost_bin_empty', label: 'Compost bin 0.8 m, empty' },
    lift: [group('out_compost_bin_heap', 'Compost heap', 0, 1)],
  },
  {
    kind: 'out_pot_round',
    carcass: { kind: 'out_pot_round_empty', label: 'Large round plant pot 0.5 m, empty' },
    lift: [group('out_pot_round_plant', 'Plant, green', 2)],
  },
  {
    kind: 'out_trough',
    carcass: { kind: 'out_trough_empty', label: 'Plant trough 1.0 x 0.3 m, empty' },
    lift: [group('out_trough_plant', 'Trough plants, flowering', 2)],
  },
  {
    kind: 'out_gazebo',
    carcass: { kind: 'out_gazebo_empty', label: 'Gazebo 3 x 3 m, empty' },
    // the hanging lantern is the gazebo's light: it takes the light and the linked entity
    lift: [
      {
        kind: 'out_gazebo_lantern',
        label: 'Hanging lantern, warm',
        parts: [44, 45],
        entity: true,
        light: true,
      },
    ],
  },
  {
    kind: 'out_pergola',
    carcass: { kind: 'out_pergola_empty', label: 'Pergola 3 x 3 m, empty' },
    lift: [
      group('out_pergola_vine_a', 'Climbing vine', 20, 21, 32, 33),
      group('out_pergola_vine_b', 'Climbing vine', 22, 23, 34, 35),
    ],
  },
  {
    kind: 'out_bin_store',
    carcass: {
      kind: 'out_bin_store_empty',
      label: 'Bin store for 3 bins, empty',
      tags: 'bin store shelter',
    },
    lift: [
      group('out_bin_store_bin_green', 'Wheelie bin, green', ...span(4, 15)),
      group('out_bin_store_bin_black', 'Wheelie bin, black', ...span(16, 27)),
      group('out_bin_store_bin_blue', 'Wheelie bin, blue', ...span(28, 39)),
    ],
  },
];

// SEASONAL: catalog-seasonal.utils.ts. Decorated trees keep their ornaments and lights (they are the point of the tree); no tree has gifts baked in.
export const SEASONAL_SPLITS: SplitSpec[] = [
  // Christmas: the mantel shelf with the stockings, garland and candles hung on it
  {
    kind: 'sz_xm_stockings',
    carcass: {
      kind: 'sz_xm_stockings_empty',
      label: 'Mantel shelf, empty',
      tags: 'christmas mantel shelf fireplace',
    },
    lift: [
      group('sz_xm_stockings_stocking_red', 'Christmas stocking, red', 2, 3, 4, 5),
      group('sz_xm_stockings_stocking_green', 'Christmas stocking, green', 6, 7, 8, 9),
      group('sz_xm_stockings_stocking_red_b', 'Christmas stocking, red', 10, 11, 12, 13),
      group('sz_xm_stockings_garland', 'Pine garland, 1.2 m', ...span(14, 33)),
      ...each('sz_xm_stockings_candle', 'Pillar candle, cream', 34, 35),
    ],
  },
];

// OUTDOOR_BASIC: the older garden pieces (catalog-outdoor-basic.utils.ts)
export const OUTDOOR_BASIC_SPLITS: SplitSpec[] = [
  {
    kind: 'patio_table',
    carcass: { kind: 'patio_table_empty', label: 'Patio table, empty', tags: 'bistro table' },
    lift: [
      group('patio_table_candle', 'Table lantern with candle', 7, 8, 15),
      group('patio_table_plate', 'Plate, white', 9),
      group('patio_table_cup', 'Cup, blue', 10),
    ],
  },
  {
    kind: 'patio_chair',
    carcass: { kind: 'patio_chair_empty', label: 'Patio chair, empty' },
    lift: [group('patio_chair_pad', 'Chair seat pad, cream', 14, 18, 19)],
  },
  {
    kind: 'bench',
    carcass: { kind: 'bench_empty', label: 'Garden bench, empty' },
    lift: [
      group('bench_pad', 'Bench seat pad, orange', 14, 23),
      group('bench_cushion', 'Bench back cushion, sand', 15),
    ],
  },
  {
    kind: 'planter',
    carcass: { kind: 'planter_empty', label: 'Planter, empty' },
    lift: [
      group('planter_plants', 'Planter shrubs with flowers', 4, 5, 6, 7, 8, 9, 10, 17, 18, 19),
    ],
  },
  {
    kind: 'wheelbarrow',
    carcass: { kind: 'wheelbarrow_empty', label: 'Wheelbarrow, empty' },
    lift: [group('wheelbarrow_load', 'Wheelbarrow load, plants', 6, 7)],
  },
  {
    kind: 'bird_bath',
    carcass: { kind: 'bird_bath_empty', label: 'Bird bath, empty' },
    lift: [group('bird_bath_bird', 'Garden bird, brown', 5, 6, 8, 9)],
  },
];

/** Everything the outdoor slice splits, for the aggregate in catalog-splits.utils.ts; each catalog file applies only its own list. */
export const OUTDOOR_SPLITS: SplitSpec[] = [
  ...OUTDOOR_FILE_SPLITS,
  ...OUTDOOR_BASIC_SPLITS,
  ...SEASONAL_SPLITS,
  ...GARAGE_SPLITS,
  ...GARDEN_SEATING_SPLITS,
  ...GARDEN_OBJECT_SPLITS,
];
