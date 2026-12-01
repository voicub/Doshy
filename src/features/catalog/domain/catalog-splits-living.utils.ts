import type { Lift, SplitSpec } from './catalog-split-kit.utils';

// Living room, hall and base-living composites and what is baked into them. Part indices refer to the `parts` of the legacy kind (see /tmp/ds/parts.sh).
// Seat and back cushions that make up the sofa itself stay in the carcass: only loose scatter cushions, throws and decor are lifted.

/** `<legacy>_empty` carcass spec. */
const empty = (kind: string, label: string, tags: string, lift: Lift[]): SplitSpec => ({
  kind,
  carcass: { kind: `${kind}_empty`, label, tags },
  lift,
});

const l = (kind: string, label: string, parts: number[], tags?: string): Lift => ({
  kind,
  label,
  parts,
  ...(tags ? { tags } : {}),
});

const SOFA_TAGS = 'sofa couch';

// Scatter cushions on the straight and L-shaped seating.
export const SEATING_SPLITS: SplitSpec[] = [
  empty('dc_sofa_modern_3xl', 'Sofa, 3-seat large 240 x 100, empty', SOFA_TAGS, [
    l('dc_sofa_modern_3xl_pillow_l', 'Scatter cushion, terracotta', [22], 'pillow cushion'),
    l('dc_sofa_modern_3xl_pillow_r', 'Scatter cushion, terracotta', [23], 'pillow cushion'),
  ]),
  ...[
    {
      kind: 'dc_sofa_scandi_2',
      label: 'Scandinavian sofa, 2-seat 150 x 80, empty',
      parts: [18, 19],
    },
    {
      kind: 'dc_sofa_scandi_3',
      label: 'Scandinavian sofa, 3-seat 200 x 85, empty',
      parts: [22, 23],
    },
  ].map(({ kind, label, parts }) =>
    empty(kind, label, SOFA_TAGS, [
      l('dc_sofa_scandi_pillow_l', 'Scatter cushion, mustard', [parts[0]], 'pillow cushion'),
      l('dc_sofa_scandi_pillow_r', 'Scatter cushion, mustard', [parts[1]]),
    ]),
  ),
  ...[
    ['dc_sofa_l_right', 'L-shaped sofa, chaise on the right 270 x 160, empty'],
    ['dc_sofa_l_left', 'L-shaped sofa, chaise on the left 270 x 160, empty'],
    ['dc_sofa_l_small_right', 'Small L-shaped sofa, chaise on the right 230 x 150, empty'],
    ['dc_sofa_l_small_left', 'Small L-shaped sofa, chaise on the left 230 x 150, empty'],
  ].map(([kind, label]) =>
    empty(kind, label, SOFA_TAGS, [
      l('dc_sofa_l_pillow', 'Scatter cushion, mustard', [14], 'pillow cushion'),
    ]),
  ),
  empty('dc_ottoman_tray_90', 'Ottoman 90 x 90, empty', 'ottoman footstool', [
    l('dc_ottoman_tray_90_tray', 'Serving tray, wood', [6, 7, 8, 9], 'tray'),
  ]),
];

// base-living kinds: sofas, armchair, TV bench, shelves, racks and bedroom pieces (BASE_LIVING).
const BASE_SPLITS: SplitSpec[] = [
  empty('ektorp', 'EKTORP 3-seat sofa, empty', SOFA_TAGS, [
    l('ektorp_pillow_terra', 'Scatter cushion, terracotta', [16], 'pillow cushion'),
    l('ektorp_pillow_cream', 'Scatter cushion, cream', [17], 'pillow cushion'),
  ]),
  empty('kivik_corner', 'KIVIK corner sofa, empty', SOFA_TAGS, [
    l('kivik_pillow_terra', 'Scatter cushion, terracotta', [18], 'pillow cushion'),
    l('kivik_pillow_ochre', 'Scatter cushion, ochre', [19], 'pillow cushion'),
  ]),
  empty('poang', 'POANG armchair, empty', 'armchair', [
    l('poang_pillow', 'Scatter cushion, ochre', [15], 'pillow cushion'),
  ]),
];

// catalog-home-living.utils.ts (HOME_LIVING).
export const HOME_LIVING_SPLITS: SplitSpec[] = [
  empty('lv_friheten_corner', 'FRIHETEN corner sofa bed, empty', 'sofa bed couch', [
    l('lv_friheten_pillow_grey', 'Scatter cushion, grey', [17], 'pillow cushion'),
    l('lv_friheten_pillow_sand', 'Scatter cushion, sand', [18], 'pillow cushion'),
    l('lv_friheten_throw', 'Throw blanket, camel, folded', [19, 20], 'throw blanket'),
  ]),
  // the real KALLSÖ bench: the seat and frame stay (offered as `lv_kallso_bench_frame`), the two slatted shoe shelves between the legs are lifted off as a hidden remnant
  // that keeps a separated plan identical; the drawer offers the standalone shoe storage (catalog-kallso.utils.ts) instead. The hall composites are in catalog-splits-kallso.utils.ts.
  {
    kind: 'lv_kallso_bench',
    carcass: {
      kind: 'lv_kallso_bench_frame',
      label: 'KALLSÖ bench seat and frame, no shoe shelves (grey/pine) 80 x 38 cm',
      tags: 'kallso kallsö hall entryway bench pine grey seat frame',
    },
    lift: [
      {
        kind: 'lv_kallso_bench_shelves',
        label: 'KALLSÖ bench shoe shelves, two tiers',
        parts: [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
        floor: true,
        tags: 'kallso shoe shelves',
      },
    ],
  },
];

const TV_STORAGE_SPLITS: SplitSpec[] = [
  empty('besta_tv', 'BESTA TV bench', 'tv unit tv bench media console', [
    {
      kind: 'besta_tv_tv',
      label: 'TV 55 inch on stand',
      parts: [10, 11, 12, 13, 20, 21],
      cat: 'Appliances',
      tags: 'tv television screen',
      entity: true,
      light: true,
    },
    l('besta_tv_box', 'Streaming box', [14], 'set top box console'),
    l('besta_tv_plant', 'Plant in pot', [15, 16], 'plant pot'),
  ]),
  empty('billy', 'BILLY bookcase, empty', 'bookcase shelf', [
    l('billy_boxes_a', 'Storage box, wood', [10], 'box basket'),
    l('billy_books_a', 'Book row, five books', [11, 12, 13, 14, 15], 'books'),
    l('billy_book_lean', 'Book, leaning', [35], 'book'),
    l('billy_vase_plant', 'Vase with plant', [16, 17], 'plant vase'),
    l('billy_books_b', 'Book row, four books', [18, 19, 20, 21], 'books'),
    l('billy_box_red', 'Storage box, red', [22], 'box'),
    l('billy_box_blue', 'Storage box, blue', [23], 'box'),
    l('billy_box_mustard', 'Storage box, mustard', [24], 'box'),
    l('billy_linen', 'Folded linen', [36], 'towel linen'),
    l('billy_plate', 'Decorative plate', [37], 'plate ornament'),
  ]),
  empty('kallax', 'KALLAX shelf 4x2, empty', 'shelf cube bookcase', [
    l('kallax_bin_terra', 'Storage bin with label, terracotta', [9, 25, 29], 'box basket'),
    l('kallax_bin_blue', 'Storage bin with label, blue', [10, 26], 'box basket'),
    l('kallax_bin_mustard', 'Storage bin with label, mustard', [16, 27], 'box basket'),
    l('kallax_bin_green', 'Storage bin with label, green', [22, 28], 'box basket'),
    l('kallax_books_a', 'Book row, five books', [11, 12, 13, 14, 15], 'books'),
    l('kallax_books_b', 'Book row, four books', [17, 18, 19, 20], 'books'),
    l('kallax_vase', 'Vase, cream', [21], 'vase'),
    l('kallax_vase_plant', 'Vase with plant', [23, 24], 'plant vase'),
  ]),
  empty('lack_coffee', 'LACK coffee table, empty', 'coffee table', [
    l('lack_coffee_fruit_bowl', 'Fruit bowl with fruit', [6, 7, 8], 'bowl fruit'),
    l('lack_coffee_books', 'Book stack, two books', [9, 10, 14, 15], 'books'),
    l('lack_coffee_cup', 'Cup, white', [11], 'cup mug'),
    l('lack_coffee_magazine', 'Magazine', [12], 'magazine'),
  ]),
  empty('lack_side', 'LACK side table, empty', 'side table', [
    l('lack_side_plant', 'Plant in pot', [6, 7], 'plant pot'),
    l('lack_side_books', 'Book stack, two books', [8, 9], 'books'),
  ]),
  empty('coat_rack', 'Coat rack, empty', 'coat stand hanger', [
    l('coat_rack_coat_green', 'Coat, green', [7], 'coat jacket'),
    l('coat_rack_bag_brown', 'Shoulder bag, brown', [8], 'bag'),
    l('coat_rack_hat', 'Hat, cream', [9], 'hat cap'),
    l('coat_rack_bag_blue', 'Bag, blue', [10], 'bag'),
  ]),
  empty('shoe_rack', 'Shoe rack, empty', 'shoe storage', [
    l('shoe_rack_shoes_black', 'Pair of shoes, black', [9, 15, 20], 'shoes'),
    l('shoe_rack_shoes_red', 'Pair of shoes, red', [10, 16, 21], 'shoes'),
    l('shoe_rack_shoes_cream', 'Pair of shoes, cream', [11, 17, 22], 'shoes'),
    l('shoe_rack_shoes_blue', 'Pair of shoes, blue', [12, 18], 'shoes'),
    l('shoe_rack_shoes_black_b', 'Pair of shoes, black', [13, 19], 'shoes'),
    l('shoe_rack_bag', 'Canvas bag, mustard', [14], 'bag'),
  ]),
];

const BEDDING_SPLITS: SplitSpec[] = [
  empty('malm_bed', 'MALM bed 160, empty', 'bed frame', [
    l(
      'malm_bed_duvet',
      'Duvet, blue grey, quilted',
      [12, 13, 14, 15, 21, 22, 23, 24, 25, 26, 27, 28],
      'duvet quilt',
    ),
    l('malm_bed_throw', 'Throw, camel', [16], 'throw blanket'),
    l('malm_bed_pillow', 'Pillow, white', [17], 'pillow'),
    l('malm_bed_pillow', 'Pillow, white', [18]),
    l('malm_bed_cushion', 'Cushion, terracotta', [19], 'cushion pillow'),
    l('malm_bed_bolster', 'Bolster pillow, off white', [20], 'pillow bolster'),
  ]),
  empty('bed_frame', 'Bed frame 140, empty', 'bed frame', [
    l('bed_frame_duvet', 'Duvet, sage, quilted', [13, 14, 19, 20, 21, 22, 23], 'duvet quilt'),
    l('bed_frame_throw', 'Throw, camel', [15], 'throw blanket'),
    l('bed_frame_pillow', 'Pillow, white', [16], 'pillow'),
    l('bed_frame_pillow', 'Pillow, white', [17]),
  ]),
  empty('malm_night', 'MALM nightstand, empty', 'bedside table', [
    l('malm_night_book', 'Book, red', [7], 'book'),
    l('malm_night_dish', 'Trinket dish, steel', [8], 'dish tray'),
  ]),
  empty('hemnes_chest', 'HEMNES chest of 6 drawers, empty', 'dresser drawers', [
    l('hemnes_chest_plant', 'Plant in pot', [18, 19], 'plant pot'),
    l('hemnes_chest_frame', 'Photo frame, wood', [20, 21], 'picture frame'),
  ]),
];

export const BASE_LIVING_SPLITS: SplitSpec[] = [
  ...BASE_SPLITS,
  ...TV_STORAGE_SPLITS,
  ...BEDDING_SPLITS,
];

export const LIVING_SPLITS: SplitSpec[] = [
  ...SEATING_SPLITS,
  ...HOME_LIVING_SPLITS,
  ...BASE_LIVING_SPLITS,
];
