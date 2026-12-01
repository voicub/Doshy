import type { Def } from './catalog.utils';
import type { Lift, SplitSpec } from './catalog-split-kit.utils';
import { bookRows, range } from './catalog-splits-books.utils';

const empty = (legacy: string, label: string, tags: string) => ({
  kind: `${legacy}_empty`,
  label,
  tags,
});

/** Books by shelf row plus the listed extras; the row detection reads the legacy parts, so no index is retyped. */
const withBooks =
  (id: string, extra: Lift[] = []) =>
  (d: Def): Lift[] => [...bookRows(d, id), ...extra];

const plant = (id: string, parts: number[]): Lift => ({
  kind: `${id}_plant`,
  label: 'Potted plant, small',
  parts,
  tags: 'plant pot',
});

const bowl = (id: string, parts: number[]): Lift => ({
  kind: `${id}_bowl`,
  label: 'Wooden bowl',
  parts,
  tags: 'bowl decor',
});

const bookcase = (
  id: string,
  label: string,
  extra: Lift[] = [],
  tags = 'bookcase bookshelf shelf',
): SplitSpec => ({ kind: id, carcass: empty(id, label, tags), lift: withBooks(id, extra) });

const tvUnit = (id: string, label: string): SplitSpec => ({
  kind: id,
  carcass: empty(id, label, 'tv unit tv bench media console'),
  lift: [
    {
      kind: `${id}_media_box`,
      label: 'Media player box',
      parts: [11, 12],
      tags: 'media player set top box console',
    },
  ],
});

/** Books, bowls, bottles and the like on the storage pieces of decor/storage.utils.ts. */
export const SHELF_SPLITS: SplitSpec[] = [
  bookcase('dc_bookcase_tall_80', 'Bookcase, tall 80 x 30', [
    bowl('dc_bookcase_tall_80', [15]),
    bowl('dc_bookcase_tall_80', [35]),
  ]),
  bookcase('dc_bookcase_tall_120', 'Bookcase, tall wide 120 x 32', [
    {
      kind: 'dc_bookcase_tall_120_book_stack',
      label: 'Books, flat stack of 3',
      parts: [36, 37, 38],
      tags: 'books book stack',
    },
  ]),
  bookcase('dc_bookcase_low_120', 'Bookcase, low 120 x 30', [bowl('dc_bookcase_low_120', [21])]),
  bookcase('dc_bookcase_ladder', 'Ladder shelf 60 x 50', [plant('dc_bookcase_ladder', [14, 15])]),
  bookcase('dc_shelf_open_industrial', 'Open shelving unit, black and wood 90 x 35', [
    plant('dc_shelf_open_industrial', [16, 17]),
    {
      kind: 'dc_shelf_open_industrial_crate',
      label: 'Storage box, dark wood with label',
      parts: [18, 24],
      tags: 'box crate storage',
    },
  ]),
  bookcase('dc_wall_shelves_3', 'Wall shelves, 3 rows 90 x 22', [
    plant('dc_wall_shelves_3', [11, 12]),
    {
      kind: 'dc_wall_shelves_3_box',
      label: 'Decor box, dark wood',
      parts: [13],
      tags: 'box decor',
    },
    {
      kind: 'dc_wall_shelves_3_vase',
      label: 'Vase, blue',
      parts: [19],
      tags: 'vase decor',
    },
    {
      kind: 'dc_wall_shelves_3_orb',
      label: 'Decor orb, brass',
      parts: [20],
      tags: 'sphere ball decor',
    },
  ]),
  bookcase('dc_wall_shelves_2', 'Wall shelves, 2 rows 60 x 22', [
    plant('dc_wall_shelves_2', [11, 12]),
    {
      kind: 'dc_wall_shelves_2_box',
      label: 'Decor box, dark wood',
      parts: [13],
      tags: 'box decor',
    },
  ]),
  bookcase('dc_wall_shelf_single', 'Wall shelf, single 60 x 22'),
  tvUnit('dc_tv_unit_150', 'TV unit, low 150 x 40'),
  tvUnit('dc_tv_unit_180', 'TV unit, low 180 x 40'),
  tvUnit('dc_tv_unit_220', 'TV unit, low 220 x 40'),
  {
    kind: 'dc_hall_tree',
    carcass: empty('dc_hall_tree', 'Hall tree with bench and hooks 90 x 40', 'hall tree entryway'),
    lift: (d) => [
      ...bookRows(d, 'dc_hall_tree'),
      {
        kind: 'dc_hall_tree_seat_pad',
        label: 'Seat pad, linen 80 x 34',
        parts: [17],
        tags: 'seat pad cushion bench',
      },
    ],
  },
  {
    kind: 'dc_coat_rack_wall',
    carcass: empty('dc_coat_rack_wall', 'Wall coat rack, 5 hooks 90 x 16', 'coat rack hooks'),
    lift: [
      {
        kind: 'dc_coat_rack_wall_jacket',
        label: 'Jacket, blue, on a hook',
        parts: [11, 13],
        tags: 'jacket coat clothes',
      },
      {
        kind: 'dc_coat_rack_wall_bag',
        label: 'Leather bag, on a hook',
        parts: [12, 14, 15],
        tags: 'bag leather satchel',
      },
    ],
  },
  {
    kind: 'dc_basket_blanket',
    carcass: empty('dc_basket_blanket', 'Wicker basket, empty 50 x 50', 'basket wicker'),
    lift: [
      {
        kind: 'dc_basket_blanket_blankets',
        label: 'Blankets, rolled',
        parts: [6, 7],
        tags: 'blanket throw rolled',
      },
    ],
  },
  {
    kind: 'dc_wine_rack',
    carcass: empty('dc_wine_rack', 'Wine rack, floor, empty 60 x 30', 'wine rack bottles'),
    // Five rows laid on the slats: 5 bottles, 4 staggered, 5, 4, 5. A bottle is three parts (body, neck, label).
    lift: [
      ['dc_wine_rack_bottles_5', 9, 23],
      ['dc_wine_rack_bottles_4', 24, 35],
      ['dc_wine_rack_bottles_5', 36, 50],
      ['dc_wine_rack_bottles_4', 51, 62],
      ['dc_wine_rack_bottles_5', 63, 77],
    ].map(([kind, a, b]) => ({
      kind: String(kind),
      label: `Wine bottles, row of ${Number(b) - Number(a) > 12 ? 5 : 4}`,
      parts: range(Number(a), Number(b)),
      tags: 'wine bottles',
    })),
  },
  {
    kind: 'dc_display_cabinet',
    carcass: empty(
      'dc_display_cabinet',
      'Display cabinet, glass doors, empty 90 x 40',
      'display cabinet vitrine',
    ),
    // Twelve ornaments, one row of four per glass shelf.
    lift: [
      ['dc_display_cabinet_vases_low', [18, 21, 24, 27], 'Vases, row of 4 (low shelf)'],
      ['dc_display_cabinet_bowls', [19, 22, 25, 28], 'Small bowls, row of 4'],
      ['dc_display_cabinet_vases_high', [20, 23, 26, 29], 'Vases, row of 4 (top shelf)'],
    ].map(([kind, parts, label]) => ({
      kind: String(kind),
      label: String(label),
      parts: parts as number[],
      tags: 'vase vases bowl ornament decor',
    })),
  },
];
