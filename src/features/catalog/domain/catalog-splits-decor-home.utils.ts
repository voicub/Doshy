import type { SplitSpec } from './catalog-split-kit.utils';

// Sets in decor/home.utils.ts: the first object of a set stays in the "_empty" kind (the kit needs a carcass), every other object is lifted.
// Part indices refer to the legacy kind's `parts` (see /tmp/ds/parts.sh).
export const HOME_SPLITS: SplitSpec[] = [
  {
    kind: 'dc_vase_set',
    carcass: { kind: 'dc_vase_set_empty', label: 'Vase, cream 12 x 30', tags: 'vase ceramic' },
    lift: [
      { kind: 'dc_vase_set_terracotta', label: 'Vase, terracotta 20 x 26', parts: [1, 3] },
      { kind: 'dc_vase_set_blue', label: 'Vase, blue 11 x 18', parts: [2] },
    ],
  },
  {
    kind: 'dc_vase_flowers',
    carcass: { kind: 'dc_vase_flowers_empty', label: 'Vase, pale blue', tags: 'vase glass' },
    lift: [
      {
        kind: 'dc_vase_flowers_bouquet',
        label: 'Flower bouquet',
        // every part after the vase (index 0) is a stem, a bloom or a leaf
        parts: (_p, i) => i >= 1,
        tags: 'flowers bouquet blooms',
      },
    ],
  },
  {
    kind: 'dc_candles_3',
    carcass: {
      kind: 'dc_candles_3_empty',
      label: 'Candle board, wood 30 x 14',
      tags: 'tray board',
    },
    lift: [
      { kind: 'dc_candles_3_tall', label: 'Candle, tall', parts: [1, 2, 3], tags: 'candle' },
      { kind: 'dc_candles_3_mid', label: 'Candle, medium', parts: [4, 5, 6], light: true },
      { kind: 'dc_candles_3_short', label: 'Candle, short', parts: [7, 8, 9] },
    ],
  },
  {
    kind: 'dc_books_stack_small',
    carcass: { kind: 'dc_books_stack_small_empty', label: 'Book, red', tags: 'book' },
    lift: [
      { kind: 'dc_books_stack_small_blue', label: 'Book, blue', parts: [1, 6] },
      { kind: 'dc_books_stack_small_yellow', label: 'Book, yellow', parts: [2, 7] },
      { kind: 'dc_books_stack_small_green', label: 'Book, green', parts: [3, 8] },
      { kind: 'dc_books_stack_small_vase', label: 'Small vase, terracotta', parts: [4] },
    ],
  },
  {
    kind: 'dc_books_stack_large',
    carcass: { kind: 'dc_books_stack_large_empty', label: 'Coffee-table book, red', tags: 'book' },
    lift: [
      { kind: 'dc_books_stack_large_blue', label: 'Coffee-table book, blue', parts: [1, 8] },
      { kind: 'dc_books_stack_large_yellow', label: 'Coffee-table book, yellow', parts: [2, 9] },
      { kind: 'dc_books_stack_large_green', label: 'Coffee-table book, green', parts: [3, 10] },
      { kind: 'dc_books_stack_large_cream', label: 'Coffee-table book, cream', parts: [4, 11] },
      { kind: 'dc_books_stack_large_purple', label: 'Coffee-table book, purple', parts: [5, 12] },
      { kind: 'dc_books_stack_large_vase', label: 'Small vase, terracotta', parts: [6] },
    ],
  },
  {
    kind: 'dc_cushions_sofa_3',
    carcass: {
      kind: 'dc_cushions_sofa_3_empty',
      label: 'Cushion, terracotta 42',
      tags: 'cushion pillow',
    },
    lift: [
      { kind: 'dc_cushions_sofa_3_cream', label: 'Cushion, cream 42', parts: [1, 5, 8] },
      { kind: 'dc_cushions_sofa_3_blue', label: 'Cushion, blue 40', parts: [2, 6, 9] },
      { kind: 'dc_cushions_sofa_3_lumbar', label: 'Lumbar cushion, mustard', parts: [3] },
    ],
  },
  {
    kind: 'dc_floor_cushions_stack',
    carcass: {
      kind: 'dc_floor_cushions_stack_empty',
      label: 'Floor cushion, terracotta 70',
      tags: 'floor cushion pouf',
    },
    lift: [
      {
        kind: 'dc_floor_cushions_stack_sage',
        label: 'Floor cushion, sage 64',
        parts: [4, 5, 6, 7],
      },
      {
        kind: 'dc_floor_cushions_stack_mustard',
        label: 'Floor cushion, mustard 58',
        parts: [8, 9, 10, 11],
      },
    ],
  },
  {
    kind: 'dc_tv_decor_set',
    carcass: {
      kind: 'dc_tv_decor_set_empty',
      label: 'Soundbar, black 70',
      tags: 'soundbar speaker',
    },
    lift: [
      { kind: 'dc_tv_decor_set_books', label: 'Books, four upright', parts: [2, 3, 4, 5] },
      { kind: 'dc_tv_decor_set_vase', label: 'Tall vase with foliage', parts: [6, 7] },
      { kind: 'dc_tv_decor_set_plant', label: 'Small potted plant', parts: [8, 9] },
      { kind: 'dc_tv_decor_set_bowl', label: 'Decor bowl with brass ball', parts: [10, 11] },
    ],
  },
  {
    kind: 'dc_fireplace_mantel',
    carcass: { kind: 'dc_fireplace_mantel_empty', label: 'Fireplace with mantel, empty' },
    lift: [{ kind: 'dc_fireplace_mantel_logs', label: 'Firewood logs, three', parts: [7, 8, 9] }],
  },
  {
    kind: 'dc_fireplace_stone',
    carcass: { kind: 'dc_fireplace_stone_empty', label: 'Fireplace, stone chimney breast, empty' },
    lift: [{ kind: 'dc_fireplace_stone_logs', label: 'Firewood logs, two', parts: [21, 22] }],
  },
  {
    kind: 'dc_divider_cubes',
    carcass: { kind: 'dc_divider_cubes_empty', label: 'Cube shelf divider, empty', tags: 'shelf' },
    lift: [
      {
        kind: 'dc_divider_cubes_books_a',
        label: 'Books, row of six',
        parts: [9, 10, 11, 12, 13, 14],
      },
      {
        kind: 'dc_divider_cubes_books_b',
        label: 'Books, row of five',
        parts: [19, 20, 21, 22, 23],
      },
      {
        kind: 'dc_divider_cubes_bin_terracotta',
        label: 'Storage bin, terracotta',
        parts: [15, 26],
      },
      { kind: 'dc_divider_cubes_bin_blue', label: 'Storage bin, blue', parts: [18, 27] },
      { kind: 'dc_divider_cubes_bin_sage', label: 'Storage bin, sage', parts: [24, 28] },
      { kind: 'dc_divider_cubes_plant', label: 'Potted plant, small', parts: [16, 17] },
    ],
  },
];
