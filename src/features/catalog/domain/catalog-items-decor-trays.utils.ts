import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import {
  b,
  bowlHollow,
  BLACK,
  BRASS,
  BRASS_OPT,
  CERAMIC,
  cy,
  dishProfile,
  GLASS,
  item,
  MATT,
  sp,
  turned,
  WOOD,
  type Opt,
} from './catalog-items-decor-kit.utils';

// Trays: round, wooden, marble and brass, plus three styled ones with books and a candle, perfume bottles, or a decanter and glasses.

const roundTray = (r: number, c: string, o: Opt, rim = 0.054): Part[] => [
  turned(0, 0, 0, dishProfile(r, rim), c, { bevel: 0, ...o }),
  cy(0, 0.007, 0, 2 * (r - 0.01), 0.014, c, { bevel: 0, ...o }),
];

const woodTray = (w: number, d: number, c: string, handles: boolean): Part[] => {
  const wd = { ...WOOD, bevel: 0.003, m: true } as const;
  return [
    b(0, 0.007, 0, w, 0.014, d, c, wd),
    b(0, 0.034, d / 2 - 0.007, w, 0.04, 0.014, c, wd),
    b(0, 0.034, -d / 2 + 0.007, w, 0.04, 0.014, c, wd),
    ...[-1, 1].map((s) => b(s * (w / 2 - 0.007), 0.034, 0, 0.014, 0.04, d - 0.028, c, wd)),
    ...(handles
      ? [-1, 1].map((s) =>
          b(s * (w / 2 - 0.007), 0.045, 0, 0.016, 0.014, 0.1, '#3a2a1c', { detail: 2 }),
        )
      : []),
  ];
};

// Marble slab on four brass feet: a 3 cm slab would be placed as a flat rug, a real tray stands about 5 cm high.
const marbleTray = (): Part[] => [
  ...[-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => cy(sx * 0.13, 0.018, sz * 0.08, 0.02, 0.036, BRASS, BRASS_OPT)),
  ),
  b(0, 0.045, 0, 0.3, 0.018, 0.2, '#ece9e2', { tex: 'stone', rough: 0.15, bevel: 0.002 }),
  b(0.12, 0.0542, 0.04, 0.12, 0.0003, 0.012, '#b9b6b0', { detail: 1 }),
  ...[-1, 1].map((s) =>
    b(0, 0.057, s * 0.1, 0.3, 0.006, 0.004, BRASS, { ...BRASS_OPT, bevel: 0.001 }),
  ),
  ...[-1, 1].map((s) =>
    b(s * 0.15, 0.057, 0, 0.004, 0.006, 0.2, BRASS, { ...BRASS_OPT, bevel: 0.001 }),
  ),
  ...[-1, 1].map((s) =>
    b(s * 0.168, 0.057, 0, 0.03, 0.006, 0.05, BRASS, { ...BRASS_OPT, detail: 2 }),
  ),
];

const candleTray = (): Part[] => [
  ...woodTray(0.4, 0.26, '#6b4a32', false),
  b(-0.1, 0.0295, 0.0, 0.17, 0.032, 0.12, '#2f4a5c', {
    tex: 'leather',
    rough: 0.55,
    bevel: 0.002,
    r: [0, 0.1, 0],
  }),
  b(-0.1, 0.059, 0.0, 0.14, 0.026, 0.1, '#c8a24a', {
    tex: 'leather',
    rough: 0.55,
    bevel: 0.002,
    r: [0, -0.15, 0],
  }),
  turned(
    0.1,
    0.014,
    0.02,
    [
      [0.04, 0],
      [0.039, 0.1],
      [0.036, 0.11],
    ],
    '#e8e0d0',
    { ...MATT, bevel: 0 },
  ),
  sp(0.1, 0.14, 0.02, 0.026, '#ffb45a', { glow: true, twinkle: 2 }),
  turned(0.0, 0.014, 0.08, bowlHollow(0.045, 0.03), '#d9a77e', { ...CERAMIC, bevel: 0 }),
  ...[0, 1, 2].map((i) =>
    sp(-0.01 + i * 0.012, 0.03, 0.08 + (i % 2) * 0.01, 0.022, '#f4f1ea', MATT),
  ),
];

const perfumeTray = (): Part[] => [
  b(0, 0.006, 0, 0.3, 0.012, 0.2, '#c8d3d8', { metal: 1, rough: 0.04, bevel: 0.001 }),
  ...[-1, 1].map((s) =>
    b(0, 0.016, s * 0.0975, 0.3, 0.012, 0.005, BRASS, { ...BRASS_OPT, bevel: 0.001 }),
  ),
  ...[-1, 1].map((s) =>
    b(s * 0.1475, 0.016, 0, 0.005, 0.012, 0.2, BRASS, { ...BRASS_OPT, bevel: 0.001 }),
  ),
  b(-0.09, 0.062, 0, 0.06, 0.1, 0.04, '#e8c9a0', { ...GLASS, bevel: 0.002 }),
  b(-0.09, 0.122, 0, 0.032, 0.025, 0.028, BRASS, BRASS_OPT),
  turned(
    0.0,
    0.012,
    0.01,
    [
      [0.03, 0],
      [0.03, 0.08],
      [0.012, 0.09],
      [0.012, 0.11],
    ],
    '#f2d4dc',
    { ...GLASS, bevel: 0 },
  ),
  cy(0, 0.135, 0.01, 0.026, 0.03, BRASS, BRASS_OPT),
  cy(0.09, 0.045, -0.01, 0.05, 0.066, '#2b2c30', { ...GLASS, bevel: 0 }),
  cy(0.09, 0.09, -0.01, 0.03, 0.026, BLACK, { tex: 'plastic' }),
];

const drinksTray = (): Part[] => [
  ...roundTray(0.19, '#6b4a32', { ...WOOD, m: true }, 0.028),
  turned(
    -0.06,
    0.014,
    -0.02,
    [
      [0.05, 0],
      [0.058, 0.04],
      [0.052, 0.1],
      [0.024, 0.16],
      [0.02, 0.2],
      [0.026, 0.21],
    ],
    '#b8722e',
    { ...GLASS, bevel: 0 },
  ),
  cy(-0.06, 0.238, -0.02, 0.034, 0.034, '#b8722e', { ...GLASS, bevel: 0 }),
  ...[0, 1].map((i) =>
    turned(0.07, 0.014, -0.05 + i * 0.1, dishProfile(0.034, 0.09, 0.003, 0.014), '#dfeaf0', {
      ...GLASS,
      bevel: 0,
    }),
  ),
];

export const ITEMS_DECOR_TRAYS: Record<string, Def> = {
  it_tray_round_wood_36: item(
    'Decor',
    'Round wooden tray 36',
    'serving ottoman coffee table',
    roundTray(0.18, '#b98a55', { ...WOOD, m: true }),
  ),
  it_tray_wood_45x30: item(
    'Decor',
    'Wooden tray with handles 45 x 30',
    'serving breakfast ottoman rectangular',
    woodTray(0.45, 0.3, '#b98a55', true),
  ),
  it_tray_marble_30x20: item(
    'Decor',
    'Marble tray with brass rim 30 x 20',
    'stone vanity serving rectangular',
    marbleTray(),
  ),
  it_tray_brass_30: item(
    'Decor',
    'Brass round tray 30',
    'metal gold serving vanity',
    roundTray(0.15, BRASS, BRASS_OPT, 0.052),
  ),
  it_tray_candle_books: item(
    'Decor',
    'Tray with books, a candle and a dish 40 x 26',
    'ottoman styling coffee table',
    candleTray(),
  ),
  it_tray_perfume_mirror: item(
    'Decor',
    'Mirror tray with perfume bottles 30 x 20',
    'vanity dresser cologne fragrance',
    perfumeTray(),
  ),
  it_tray_decanter_glasses: item(
    'Decor',
    'Drinks tray with decanter and two glasses 38',
    'bar whisky tumbler serving',
    drinksTray(),
  ),
};
