import type { SplitSpec } from './catalog-split-kit.utils';
import { each, group, span } from './catalog-splits-outdoor-kit.utils';

// Garden pieces with loose things baked in: plants in planters, bottles on a bar cart, bikes on a stand, logs in a store, toys in a sandbox.
// Part indices refer to the legacy kind's `parts` (src/features/garden/domain/garden/*.utils.ts).
export const GARDEN_OBJECT_SPLITS: SplitSpec[] = [
  {
    kind: 'gd_bar_cart',
    carcass: { kind: 'gd_bar_cart_empty', label: 'Bar cart 0.9 m, empty', tags: 'drinks trolley' },
    lift: [
      group('gd_bar_cart_bottle_green', 'Bottle, green', 14, 15),
      group('gd_bar_cart_bottle_green', 'Bottle, green', 29, 30),
      group('gd_bar_cart_bottle_brown', 'Bottle, brown', 16, 17),
      group('gd_bar_cart_bottle_gold', 'Bottle, gold', 18, 19),
      group('gd_bar_cart_bottle_blue', 'Bottle, blue', 20, 21),
      group('gd_bar_cart_bottle_plum', 'Bottle, plum', 27, 28),
      ...each('gd_bar_cart_glass', 'Drinking glass', 22, 23, 24),
      group('gd_bar_cart_ice_bucket', 'Ice bucket with ice', 25, 26),
      group('gd_bar_cart_tray', 'Serving tray, cream', 31),
    ],
  },
  {
    kind: 'gd_outdoor_kitchen_island',
    carcass: {
      kind: 'gd_outdoor_kitchen_island_empty',
      label: 'Outdoor kitchen island 2.4 x 0.9 m, empty',
      tags: 'outdoor kitchen bbq counter',
    },
    lift: [
      group('gd_outdoor_island_stool', 'Bar stool, wood seat', 26, 27, 28, 29),
      group('gd_outdoor_island_stool', 'Bar stool, wood seat', 30, 31, 32, 33),
    ],
  },
  {
    kind: 'gd_potting_bench_frame',
    carcass: {
      kind: 'gd_potting_bench_frame_empty',
      label: 'Potting bench with cold frame 1.2 m, empty',
      tags: 'potting bench cold frame',
    },
    lift: [
      group('gd_potting_pot_a', 'Terracotta pot with plant', 22, 23),
      group('gd_potting_pot_b', 'Terracotta pot with plant', 24, 25),
      group('gd_potting_pot_a', 'Terracotta pot with plant', 26, 27),
      group('gd_potting_seed_tray', 'Seed tray with seedlings', 28, 29, 30, 31),
    ],
  },
  {
    kind: 'gd_hose_reel_can',
    carcass: {
      kind: 'gd_hose_reel_can_empty',
      label: 'Hose reel 0.6 m',
      tags: 'garden hose reel',
    },
    lift: [group('gd_hose_reel_watering_can', 'Watering can, green', 10, 11, 12, 13, 14, 15)],
  },
  {
    kind: 'gd_bike_stand_3',
    carcass: {
      kind: 'gd_bike_stand_3_empty',
      label: 'Bike stand for 3 bikes 1.8 m, empty',
      tags: 'bike rack stand',
    },
    lift: [
      group('gd_bike_stand_bike', 'Bicycle, red', ...span(10, 43)),
      group('gd_bike_stand_bike', 'Bicycle, red', ...span(44, 77)),
      group('gd_bike_stand_bike', 'Bicycle, red', ...span(78, 111)),
    ],
  },
  {
    kind: 'gd_log_store_roof',
    carcass: {
      kind: 'gd_log_store_roof_empty',
      label: 'Log store with roof 1.5 m, empty',
      tags: 'log store firewood shelter',
    },
    // the stacked logs are the only 0.13 x 0.5 horizontal cylinders
    lift: [
      {
        kind: 'gd_log_store_logs',
        label: 'Stack of firewood logs',
        parts: (p) => p.shape === 'cyl' && p.s[0] === 0.13 && p.s[1] === 0.5,
      },
    ],
  },
  {
    kind: 'gd_play_mud_kitchen',
    carcass: {
      kind: 'gd_play_mud_kitchen_empty',
      label: 'Mud kitchen for kids 1.1 m, empty',
      tags: 'play kitchen kids',
    },
    lift: [
      group('gd_mud_kitchen_pot', 'Terracotta pot', 20),
      group('gd_mud_kitchen_pan', 'Steel pan', 21),
    ],
  },
  {
    kind: 'gd_play_sandbox_canopy',
    carcass: {
      kind: 'gd_play_sandbox_canopy_empty',
      label: 'Sandbox with seats and canopy 1.5 m, empty',
      tags: 'sandpit kids canopy',
    },
    lift: [
      group('gd_sandbox_bucket_red', 'Sand bucket, red', 15),
      group('gd_sandbox_bucket_blue', 'Sand bucket, blue', 16),
      group('gd_sandbox_spade', 'Sand spade, yellow', 17),
    ],
  },
  // plants in planters: the plant is its own item, the planter keeps its soil
  {
    kind: 'gd_planter_square_shrub',
    carcass: { kind: 'gd_planter_square_shrub_empty', label: 'Square planter 0.6 m, empty' },
    lift: [group('gd_planter_square_shrub_plant', 'Shrub, green', 7)],
  },
  {
    kind: 'gd_planter_corten',
    carcass: { kind: 'gd_planter_corten_empty', label: 'Corten steel planter 1.5 m, empty' },
    lift: [
      group('gd_planter_corten_plant_green', 'Plant, green', 9),
      group('gd_planter_corten_plant_violet_a', 'Plant, violet', 10),
      group('gd_planter_corten_plant_violet_b', 'Plant, violet', 11),
    ],
  },
  {
    kind: 'gd_planter_stepped_cubes',
    carcass: {
      kind: 'gd_planter_stepped_cubes_empty',
      label: 'Stepped cube planters, set of 3, empty',
    },
    lift: [
      group('gd_planter_cubes_plant_s', 'Shrub with flowers, small', 2, 3, 4, 5, 6),
      group('gd_planter_cubes_plant_m', 'Shrub with flowers, medium', 9, 10, 11, 12, 13),
      group('gd_planter_cubes_plant_l', 'Shrub with flowers, large', 16, 17, 18, 19, 20),
    ],
  },
  {
    kind: 'gd_half_barrel',
    carcass: { kind: 'gd_half_barrel_empty', label: 'Half barrel planter 0.6 m, empty' },
    lift: [group('gd_half_barrel_plant', 'Flowering plant, terracotta', 19)],
  },
  {
    kind: 'gd_urn_terracotta',
    carcass: { kind: 'gd_urn_terracotta_empty', label: 'Terracotta urn 0.6 x 0.9 m, empty' },
    lift: [group('gd_urn_plant', 'Plant, green', 11)],
  },
  {
    kind: 'gd_pot_tower',
    carcass: { kind: 'gd_pot_tower_empty', label: 'Tiered pot tower 1.1 m, empty' },
    lift: [
      group('gd_pot_tower_tier1', 'Strawberries', 12, 13, 14, 15, 16, 17),
      group('gd_pot_tower_tier2', 'Herbs, tier 2', 18, 19, 20, 21, 22),
      group('gd_pot_tower_tier3', 'Herbs, tier 3', 23, 24, 25, 26),
      group('gd_pot_tower_top', 'Plant, top pot', 27),
    ],
  },
  {
    kind: 'gd_hanging_baskets_crook',
    carcass: {
      kind: 'gd_hanging_baskets_crook_empty',
      label: 'Hanging baskets on double crook 2.0 m, empty',
    },
    lift: [
      group('gd_hanging_basket_plant_a', 'Basket plant with flowers', 12, 13, 14),
      group('gd_hanging_basket_plant_b', 'Basket plant with flowers', 18, 19, 20),
    ],
  },
  {
    kind: 'gd_window_box_hanging',
    carcass: { kind: 'gd_window_box_hanging_empty', label: 'Hanging window box 1.0 m, empty' },
    lift: [group('gd_window_box_plants', 'Window box plants', 7, 8, 9, 10)],
  },
];
