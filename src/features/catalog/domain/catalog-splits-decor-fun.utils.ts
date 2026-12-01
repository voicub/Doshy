import type { SplitSpec } from './catalog-split-kit.utils';

// Composites in decor/fun.utils.ts (guitar on a stand, aquariums, toys, kids furniture). Part indices refer to the legacy kind's `parts`.
// The three aquariums share one layout of parts 16..33, so their plants, fish and rock reuse the same item ids.
const aquarium = (size: string, id: string): SplitSpec => ({
  kind: id,
  carcass: {
    kind: `${id}_empty`,
    label: `Aquarium with cabinet ${size}, empty`,
    tags: 'fish tank aquarium',
  },
  lift: [
    { kind: 'dc_aquarium_plant_a', label: 'Aquarium plant, left', parts: [16, 17] },
    { kind: 'dc_aquarium_plant_b', label: 'Aquarium plant, right', parts: [18, 19] },
    { kind: 'dc_aquarium_plant_c', label: 'Aquarium plant, middle', parts: [20, 21] },
    { kind: 'dc_aquarium_fish_orange', label: 'Fish, orange', parts: [22, 23, 24], tags: 'fish' },
    { kind: 'dc_aquarium_fish_yellow', label: 'Fish, yellow', parts: [25, 26, 27] },
    { kind: 'dc_aquarium_fish_blue', label: 'Fish, blue', parts: [28, 29, 30] },
    { kind: 'dc_aquarium_rock', label: 'Aquarium rock', parts: [33] },
  ],
});

export const FUN_SPLITS: SplitSpec[] = [
  {
    kind: 'dc_guitar_stand',
    carcass: { kind: 'dc_guitar_stand_empty', label: 'Guitar stand', tags: 'guitar stand rack' },
    lift: [
      {
        kind: 'dc_guitar_stand_guitar',
        label: 'Acoustic guitar',
        // body, soundhole, bridge, neck, head, strings, pegs and frets: everything after the stand (parts 0-4)
        parts: (_p, i) => i >= 5,
        tags: 'guitar acoustic instrument',
        offer: true,
      },
    ],
  },
  {
    kind: 'dc_kids_table_set',
    carcass: { kind: 'dc_kids_table_set_empty', label: 'Kids table', tags: 'kids table' },
    lift: [
      {
        kind: 'dc_kids_chair_red',
        label: 'Kids chair, red',
        parts: [5, 6, 7, 8, 15],
        tags: 'kids chair',
        offer: true,
      },
      {
        kind: 'dc_kids_chair_yellow',
        label: 'Kids chair, yellow',
        parts: [9, 10, 11, 12, 18],
        tags: 'kids chair',
        offer: true,
      },
    ],
  },
  {
    kind: 'dc_kids_toybox',
    carcass: {
      kind: 'dc_kids_toybox_empty',
      label: 'Toy box 70 x 40, empty',
      tags: 'toy box chest',
    },
    lift: [
      { kind: 'dc_kids_toybox_ball_yellow', label: 'Toy ball, yellow', parts: [2] },
      { kind: 'dc_kids_toybox_ball_red', label: 'Toy ball, red', parts: [3] },
      { kind: 'dc_kids_toybox_ball_green', label: 'Toy ball, green', parts: [4] },
      { kind: 'dc_kids_toybox_block', label: 'Toy block, yellow', parts: [5] },
    ],
  },
  {
    kind: 'dc_kids_blocks',
    carcass: { kind: 'dc_kids_blocks_empty', label: 'Toy block, blue', tags: 'toy block' },
    lift: [
      { kind: 'dc_kids_blocks_red', label: 'Toy block, red', parts: [1, 8] },
      { kind: 'dc_kids_blocks_yellow', label: 'Toy block, yellow', parts: [2, 9] },
      { kind: 'dc_kids_blocks_green', label: 'Toy block, green', parts: [3, 10] },
      { kind: 'dc_kids_blocks_blue_top', label: 'Toy block, blue', parts: [4] },
      { kind: 'dc_kids_blocks_red_top', label: 'Toy block, red, plain', parts: [5] },
      { kind: 'dc_kids_blocks_roof', label: 'Toy block, yellow roof', parts: [6] },
      { kind: 'dc_kids_blocks_flat', label: 'Toy block, green, flat', parts: [7] },
    ],
  },
  {
    kind: 'dc_kids_shelf',
    carcass: {
      kind: 'dc_kids_shelf_empty',
      label: 'Kids toy shelf 80 x 30, empty',
      tags: 'kids shelf',
    },
    lift: [
      { kind: 'dc_kids_shelf_bin_blue', label: 'Storage bin, blue', parts: [5, 8, 19] },
      { kind: 'dc_kids_shelf_bin_yellow', label: 'Storage bin, yellow', parts: [6, 9, 20] },
      { kind: 'dc_kids_shelf_bin_red', label: 'Storage bin, red', parts: [7, 10, 21] },
      { kind: 'dc_kids_shelf_plush_pink', label: 'Plush toy, pink', parts: [12, 15, 16] },
      { kind: 'dc_kids_shelf_plush_brown', label: 'Plush toy, brown', parts: [13, 17, 18] },
      { kind: 'dc_kids_shelf_toy', label: 'Toy robot, blue', parts: [14] },
    ],
  },
  {
    kind: 'dc_pet_bed_dog',
    carcass: {
      kind: 'dc_pet_bed_dog_empty',
      label: 'Dog bed with bolster, empty',
      tags: 'pet bed',
    },
    lift: [{ kind: 'dc_pet_bed_dog_toy', label: 'Dog toy, red', parts: [5], tags: 'pet toy' }],
  },
  ...['dc_cat_tree_150', 'dc_cat_tree_90'].map((id): SplitSpec => ({
    kind: id,
    carcass: {
      kind: `${id}_empty`,
      label: id.endsWith('150') ? 'Cat tree 1.5 m, empty' : 'Cat tree, small 90 cm, empty',
    },
    lift: [{ kind: 'dc_cat_tree_ball', label: 'Cat toy ball', parts: [9], tags: 'pet toy' }],
  })),
  aquarium('60 x 30', 'dc_aquarium_60'),
  aquarium('100 x 40', 'dc_aquarium_100'),
  aquarium('150 x 50', 'dc_aquarium_150'),
];
