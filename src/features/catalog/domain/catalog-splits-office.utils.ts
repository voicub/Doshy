import type { Lift, SplitSpec } from './catalog-split-kit.utils';

// Office and AV composites and what they are made of. Part indices refer to the `parts` of the legacy kind (printed by /tmp/ds/parts.sh while authoring;
// the reconstruction test in catalog-splits.utils.test.ts guards them). Desks keep their LED strips, cable runs and grommets: they belong to the furniture.

/** Specs for kinds in catalog-home-office.utils.ts (wrapped there). */
export const HOME_OFFICE_SPLITS: SplitSpec[] = [
  {
    kind: 'of_desk_wood_led',
    carcass: {
      kind: 'of_desk_wood_led_empty',
      label: 'Oak-top desk with ALEX drawers and LED, empty',
      tags: 'desk table office workstation drawers',
    },
    lift: [
      { kind: 'of_desk_wood_led_mat', label: 'Desk mat, black 70 x 32', parts: [24] },
      { kind: 'of_desk_wood_led_keyboard', label: 'Keyboard, silver', parts: [25, 35, 36, 37] },
      { kind: 'of_desk_wood_led_mouse', label: 'Computer mouse, silver', parts: [26] },
      { kind: 'of_desk_wood_led_laptop', label: 'Laptop, silver', parts: [27, 28, 32] },
      { kind: 'of_desk_wood_led_speaker', label: 'Desk speaker, black', parts: [29, 33, 34] },
    ],
  },
  {
    kind: 'of_desk_mini',
    carcass: {
      kind: 'of_desk_mini_empty',
      label: 'Mini desk, white, empty',
      tags: 'desk table office small',
    },
    lift: [
      { kind: 'of_desk_mini_book_teal', label: 'Book, teal', parts: [6, 16] },
      { kind: 'of_desk_mini_book_black', label: 'Book, black', parts: [7, 17] },
    ],
  },
  {
    kind: 'of_printer_3d',
    carcass: {
      kind: 'of_printer_3d_table',
      label: 'LACK-style low table, birch',
      tags: 'table low side table printer stand',
    },
    lift: [
      { kind: 'of_printer_3d_spool', label: 'Filament spool, white', parts: [18, 21] },
      {
        kind: 'of_printer_3d_unit',
        label: '3D printer, open frame',
        parts: [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19, 20, 22, 23, 24],
        tags: '3d printer fdm filament',
        entity: true,
      },
    ],
  },
  {
    kind: 'eket_open_35_books',
    carcass: {
      kind: 'eket_open_35_books_empty',
      label: 'EKET open compartment 35x35, empty',
      tags: 'eket shelf cube compartment',
    },
    lift: [
      {
        kind: 'eket_open_35_books_row',
        label: 'Row of six books',
        parts: [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
      },
    ],
  },
  {
    kind: 'of_sofa_bed_grey',
    carcass: {
      kind: 'of_sofa_bed_grey_empty',
      label: 'Grey 2-seat sofa bed, empty',
      tags: 'sofa couch settee sofa bed',
    },
    lift: [
      { kind: 'of_sofa_bed_cushion_dark', label: 'Back cushion, dark grey', parts: [6] },
      { kind: 'of_sofa_bed_cushion_mid', label: 'Back cushion, grey', parts: [7] },
      { kind: 'of_sofa_bed_throw', label: 'Throw, light grey', parts: [8, 9] },
    ],
  },
  {
    kind: 'of_kallax_white_2x4',
    carcass: {
      kind: 'of_kallax_white_2x4_empty',
      label: 'KALLAX shelf 2x4 white, empty',
      tags: 'kallax shelf shelving unit bookcase',
    },
    lift: [
      { kind: 'of_kallax_books_low', label: 'Row of six books, tall', parts: range(9, 20) },
      { kind: 'of_kallax_books_mid', label: 'Row of six books, tall', parts: range(21, 32) },
      { kind: 'of_kallax_books_high', label: 'Row of six books, tall', parts: range(33, 44) },
      { kind: 'of_kallax_bin_grey', label: 'Fabric bin, grey, labelled', parts: [45, 48] },
      { kind: 'of_kallax_bin_tan', label: 'Fabric bin, tan, labelled', parts: [46, 49] },
      { kind: 'of_kallax_vase', label: 'Vase, pale grey', parts: [47] },
    ],
  },
];

function range(a: number, b: number): number[] {
  return Array.from({ length: b - a + 1 }, (_, i) => a + i);
}

// Office-category kinds that live in catalog-base-dining.utils.ts. That file (and its wrap) belongs to the kitchen owner, who adds these to splitDining.
const BOOKCASE_LIFTS: Lift[] = [
  { kind: 'bookcase_books_a', label: 'Row of five books', parts: range(8, 12) },
  { kind: 'bookcase_book_fat', label: 'Thick book, mustard', parts: [13] },
  { kind: 'bookcase_book_lean', label: 'Book leaning, purple', parts: [34] },
  { kind: 'bookcase_books_b', label: 'Row of four books', parts: range(14, 17) },
  { kind: 'bookcase_books_c', label: 'Row of three books', parts: [20, 21, 22] },
  { kind: 'bookcase_plant_vase', label: 'Plant in a ceramic vase', parts: [18, 19], cat: 'Decor' },
  { kind: 'bookcase_basket', label: 'Fabric storage basket', parts: [23], cat: 'Decor' },
  { kind: 'bookcase_frame', label: 'Framed picture, blue', parts: [24, 33], cat: 'Decor' },
];

export const OFFICE_BASE_SPLITS: SplitSpec[] = [
  {
    kind: 'micke',
    carcass: { kind: 'micke_empty', label: 'MICKE desk, empty', tags: 'desk table office' },
    lift: [
      { kind: 'micke_keyboard', label: 'Keyboard, dark grey', parts: [8, 13, 14, 15] },
      { kind: 'micke_mouse', label: 'Computer mouse, black', parts: [9] },
      { kind: 'micke_mug', label: 'Mug, blue', parts: [10], cat: 'Decor' },
      { kind: 'micke_notebooks', label: 'Two notebooks', parts: [11, 12], cat: 'Decor' },
    ],
  },
  {
    kind: 'desk_led',
    carcass: {
      kind: 'desk_led_empty',
      label: 'Desk with LED backlight, empty',
      tags: 'desk table office gaming',
    },
    lift: [
      { kind: 'desk_led_mat', label: 'Desk mat, black 90 x 34', parts: [6] },
      { kind: 'desk_led_monitor', label: 'Monitor 34 inch with stand', parts: [7, 8, 9, 10, 23] },
      { kind: 'desk_led_keyboard', label: 'Keyboard, dark grey', parts: [11, 17, 18] },
      { kind: 'desk_led_mouse', label: 'Computer mouse, black', parts: [12] },
      { kind: 'desk_led_lamp', label: 'Desk lamp, dark grey', parts: [13, 14, 15, 22] },
      { kind: 'desk_led_mug', label: 'Mug, cream', parts: [16], cat: 'Decor' },
    ],
  },
  {
    kind: 'bookcase',
    carcass: {
      kind: 'bookcase_empty',
      label: 'Bookcase, empty',
      tags: 'bookcase shelves shelf bookshelf',
    },
    lift: BOOKCASE_LIFTS,
  },
  {
    kind: 'godmorgon',
    carcass: {
      kind: 'godmorgon_empty',
      label: 'GODMORGON vanity, empty',
      tags: 'vanity basin sink cabinet bathroom',
    },
    lift: [
      {
        kind: 'godmorgon_towel',
        label: 'Folded towel, blue',
        parts: [12, 13, 17],
        cat: 'Bathroom',
      },
      { kind: 'godmorgon_dispenser', label: 'Soap dispenser, cream', parts: [11], cat: 'Bathroom' },
    ],
  },
  {
    kind: 'bathtub',
    carcass: { kind: 'bathtub_empty', label: 'Bathtub, empty', tags: 'bath tub' },
    lift: [{ kind: 'bathtub_soap', label: 'Soap bar, terracotta', parts: [11], cat: 'Bathroom' }],
  },
  {
    kind: 'basin',
    carcass: { kind: 'basin_empty', label: 'Washbasin, empty', tags: 'sink wash basin' },
    lift: [{ kind: 'basin_soap', label: 'Soap bar, terracotta', parts: [9], cat: 'Bathroom' }],
  },
];

// ap_tv_<size>_stand: 0-20 the low media console, 21-22 the set-top box on the open shelf, 23-29 the TV with its foot plate and neck (the same indices for
// every size). The console is a real piece of furniture on its own, so these are split.
const TV_STAND_WIDTH_CM: [string, number][] = [
  ['32', 91],
  ['43', 115],
  ['55', 142],
  ['65', 164],
  ['75', 186],
];

export const AV_SPLITS: SplitSpec[] = TV_STAND_WIDTH_CM.map(([size, cm]) => ({
  kind: `ap_tv_${size}_stand`,
  carcass: {
    kind: `ap_tv_${size}_stand_empty`,
    label: `Low media console, ${cm} cm`,
    tags: 'tv unit tv bench media console stand cabinet',
    cat: 'Living',
  },
  lift: [
    { kind: 'ap_tv_stand_settop', label: 'Set-top box, black', parts: [21, 22] },
    {
      kind: `ap_tv_${size}_stand_tv`,
      label: `TV ${size}" with table foot`,
      parts: range(23, 29),
      tags: 'tv television screen',
      entity: true,
      light: true,
    },
  ],
}));

export const OFFICE_SPLITS: SplitSpec[] = [
  ...HOME_OFFICE_SPLITS,
  ...OFFICE_BASE_SPLITS,
  ...AV_SPLITS,
];
