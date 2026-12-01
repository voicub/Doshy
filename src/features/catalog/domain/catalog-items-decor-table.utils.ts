import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import {
  b,
  BLACK,
  BRASS,
  BRASS_OPT,
  CERAMIC,
  cy,
  dishProfile,
  FAB,
  FLAME,
  GLASS,
  item,
  LEATHER,
  MATT,
  sp,
  turned,
  vaseProfile,
  WOOD,
  type Opt,
} from './catalog-items-decor-kit.utils';

// Table pieces: tissue boxes, a remote tray, incense, jewellery boxes, terrariums, lidded boxes and a seagrass tray.

const tissue = (x: number, y: number, z: number, w: number, d: number): Part[] => [
  b(x, y + 0.012, z, w * 0.55, 0.026, d * 0.3, '#f6f4ee', { shape: 'sph', ...MATT }),
  b(x + 0.012, y + 0.02, z + 0.004, w * 0.3, 0.04, d * 0.2, '#fbfaf6', {
    shape: 'sph',
    ...MATT,
    r: [0, 0.5, 0.3],
  }),
];

const tissueBox = (c: string, o: Opt, w: number, d: number): Part[] => [
  b(0, 0.045, 0, w, 0.09, d, c, { bevel: 0.004, ...o }),
  b(0, 0.0905, 0, w * 0.66, 0.002, d * 0.26, '#1c1d20', { detail: 1 }),
  ...tissue(0, 0.09, 0, w, d),
];

const remoteTray = (): Part[] => {
  const lea = { ...LEATHER, bevel: 0.003 };
  const remote = (x: number, ry: number, c: string): Part[] => [
    b(x, 0.0255, 0, 0.05, 0.02, 0.17, c, {
      tex: 'plastic',
      rough: 0.4,
      bevel: 0.006,
      r: [0, ry, 0],
    }),
    ...[-0.04, -0.01, 0.02, 0.05].map((z) =>
      b(x + z * Math.sin(ry), 0.0365, z * Math.cos(ry), 0.026, 0.002, 0.014, '#7d8085', {
        detail: 2,
        r: [0, ry, 0],
      }),
    ),
  ];
  return [
    b(0, 0.006, 0, 0.3, 0.012, 0.16, '#5a3d2a', lea),
    ...[-1, 1].map((s) => b(0, 0.0345, s * 0.07, 0.3, 0.045, 0.02, '#5a3d2a', lea)),
    ...[-1, 1].map((s) => b(s * 0.14, 0.0345, 0, 0.02, 0.045, 0.12, '#5a3d2a', lea)),
    ...remote(-0.06, 0.12, '#26282c'),
    ...remote(0.06, -0.18, '#9da0a5'),
  ];
};

const stick = (x: number, z: number, lean: number, lit = true): Part[] => [
  cy(x + 0.1 * Math.sin(lean), 0.018 + 0.1 * Math.cos(lean), z, 0.003, 0.2, '#8a6a4a', {
    tex: 'wood',
    r: [0, 0, -lean],
  }),
  ...(lit
    ? [
        sp(x + 0.1 * Math.sin(lean), 0.018 + 0.2 * Math.cos(lean), z, 0.006, FLAME, {
          glow: true,
          twinkle: 2,
        }),
      ]
    : []),
];

const incenseDish = (): Part[] => [
  turned(0, 0, 0, dishProfile(0.05, 0.022, 0.006, 0.008), '#3a3f44', { ...CERAMIC, bevel: 0 }),
  cy(0, 0.016, 0, 0.088, 0.012, '#c9b88f', { ...MATT, bevel: 0 }),
  ...stick(-0.01, 0, 0.3),
  ...stick(0.012, 0.01, -0.22),
];

const incenseBoat = (): Part[] => [
  b(0, 0.01, 0, 0.24, 0.02, 0.045, '#9a6a42', { ...WOOD, bevel: 0.006 }),
  b(0, 0.0205, 0, 0.2, 0.001, 0.02, '#4a3a2c', { detail: 1 }),
  ...stick(-0.095, 0, 0.3),
  b(0.0, 0.0215, 0.0, 0.03, 0.002, 0.004, '#b9b3a8', { detail: 2 }),
];

const jewelleryBox = (c: string, lid: string, o: Opt, clasp: string): Part[] => [
  ...[-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => sp(sx * 0.095, 0.007, sz * 0.065, 0.014, clasp, BRASS_OPT)),
  ),
  b(0, 0.049, 0, 0.22, 0.08, 0.16, c, { bevel: 0.004, ...o }),
  b(0, 0.105, 0, 0.226, 0.034, 0.166, lid, { bevel: 0.006, ...o }),
  b(0, 0.083, 0.0815, 0.04, 0.016, 0.004, clasp, { ...BRASS_OPT, detail: 2 }),
  sp(0, 0.126, 0, 0.016, clasp, { ...BRASS_OPT, detail: 2 }),
  ...[-1, 1].map((s) =>
    b(s * 0.07, 0.097, -0.083, 0.03, 0.012, 0.004, clasp, { ...BRASS_OPT, detail: 2 }),
  ),
];

const terrariumGeo = (): Part[] => {
  const fr = { tex: 'metal', metal: 0.85, rough: 0.4, bevel: 0 } satisfies Opt;
  const edges = [-1, 1].flatMap((sx) => [
    ...[-1, 1].map((sz) => b(sx * 0.1, 0.12, sz * 0.1, 0.008, 0.24, 0.008, BLACK, fr)),
    ...[0.004, 0.236].map((y) => b(sx * 0.1, y, 0, 0.008, 0.008, 0.2, BLACK, fr)),
    ...[0.004, 0.236].map((y) => b(0, y, sx * 0.1, 0.2, 0.008, 0.008, BLACK, fr)),
  ]);
  const panes = [-1, 1].flatMap((s) => [
    b(s * 0.1, 0.12, 0, 0.003, 0.232, 0.19, '#dfeaf0', { ...GLASS, bevel: 0 }),
    b(0, 0.12, s * 0.1, 0.19, 0.232, 0.003, '#dfeaf0', { ...GLASS, bevel: 0 }),
  ]);
  return [
    ...edges,
    ...panes,
    b(0, 0.04, 0, 0.19, 0.06, 0.19, '#4a3a2c', { ...MATT, bevel: 0 }),
    sp(-0.03, 0.075, 0.02, 0.12, '#5f8a4a', { ...FAB, bevel: 0 }),
    sp(0.05, 0.073, -0.04, 0.08, '#6f9d58', FAB),
    ...[
      [-0.05, 0.02],
      [0.04, 0.04],
    ].flatMap(([x, z], i) => [
      cy(x, 0.12, z, 0.006, 0.1, '#5f8a4a', { tex: 'paint' }),
      sp(x, 0.17 + i * 0.02, z, 0.07, ['#7fae6a', '#9bc27a'][i], FAB),
    ]),
    sp(0.06, 0.075, 0.06, 0.04, '#9a9a96', { tex: 'stone', rough: 0.8 }),
    sp(-0.07, 0.07, -0.05, 0.03, '#b9b3a8', { tex: 'stone', rough: 0.8 }),
  ];
};

const terrariumJar = (): Part[] => [
  turned(0, 0, 0, dishProfile(0.085, 0.2, 0.004, 0.01), '#dfeaf0', { ...GLASS, bevel: 0 }),
  cy(0, 0.03, 0, 0.16, 0.05, '#4a3a2c', { ...MATT, bevel: 0 }),
  sp(-0.02, 0.06, 0.01, 0.1, '#5f8a4a', FAB),
  ...[
    [-0.025, -0.01],
    [0.03, 0.03],
  ].flatMap(([x, z], i) => [
    cy(x, 0.1, z, 0.006, 0.09, '#5f8a4a', { tex: 'paint' }),
    sp(x, 0.15 + i * 0.015, z, 0.07, ['#7fae6a', '#9bc27a'][i], FAB),
  ]),
  turned(0, 0.2, 0, vaseProfile(0.05, 0.03, 0.9), '#c9a46b', { ...WOOD, bevel: 0 }),
];

const woodBox = (c: string, o: Opt, w: number, d: number, h: number): Part[] => [
  b(0, h * 0.4, 0, w, h * 0.8, d, c, { ...o, bevel: 0.004 }),
  b(0, h * 0.8 + 0.009, 0, w + 0.006, 0.018, d + 0.006, c, { ...o, bevel: 0.004 }),
  sp(0, h * 0.8 + 0.028, 0, 0.026, BRASS, { ...BRASS_OPT, detail: 2 }),
];

const canister = (): Part[] => [
  turned(
    0,
    0,
    0,
    [
      [0.05, 0],
      [0.065, 0.02],
      [0.068, 0.12],
      [0.056, 0.16],
      [0.054, 0.175],
    ],
    '#e9e2d3',
    { ...CERAMIC, bevel: 0 },
  ),
  turned(
    0,
    0.17,
    0,
    [
      [0.052, 0],
      [0.058, 0.008],
      [0.04, 0.025],
      [0.012, 0.03],
      [0.014, 0.05],
      [0.02, 0.058],
    ],
    '#c9a46b',
    { ...WOOD, bevel: 0 },
  ),
];

const seagrassTray = (): Part[] => {
  const c = '#c9ad74';
  const o = { tex: 'wood', rough: 0.95, bevel: 0.004 } satisfies Opt;
  return [
    b(0, 0.008, 0, 0.4, 0.016, 0.3, c, o),
    ...[-1, 1].map((s) => b(0, 0.04, s * 0.143, 0.4, 0.05, 0.014, c, o)),
    ...[-1, 1].map((s) => b(s * 0.193, 0.04, 0, 0.014, 0.05, 0.272, c, o)),
    ...[-1, 1].flatMap((s) =>
      [0.025, 0.037, 0.049, 0.061].map((y) =>
        b(0, y, s * 0.1505, 0.4, 0.0015, 0.002, '#a58a56', { detail: 1 }),
      ),
    ),
    ...[-1, 1].map((s) => b(s * 0.2, 0.056, 0, 0.012, 0.02, 0.09, '#6b5a3c', { detail: 2 })),
  ];
};

export const ITEMS_DECOR_TABLE: Record<string, Def> = {
  it_tissue_box_white: item(
    'Decor',
    'Tissue box, white ceramic cover 13 x 13',
    'kleenex napkin bathroom bedside',
    tissueBox('#f1eee6', CERAMIC, 0.13, 0.13),
  ),
  it_tissue_box_wood: item(
    'Decor',
    'Tissue box, oak cover 24 x 12',
    'kleenex napkin rectangular bedside',
    tissueBox('#b98a55', { ...WOOD, m: true }, 0.24, 0.12),
  ),
  it_tray_remote_leather: item(
    'Decor',
    'Remote control tray with two remotes, leather 30 x 18',
    'valet caddy organiser sofa table',
    remoteTray(),
  ),
  it_incense_dish: item(
    'Decor',
    'Incense burner, ceramic dish with two sticks',
    'joss stick aroma burning',
    incenseDish(),
  ),
  it_incense_boat: item(
    'Decor',
    'Incense holder, wooden boat with a stick 24',
    'joss stick aroma burning ash catcher',
    incenseBoat(),
  ),
  it_jewellery_box_walnut: item(
    'Decor',
    'Jewellery box, walnut with brass clasp 23 x 17',
    'trinket dresser keepsake chest',
    jewelleryBox('#6b4a32', '#7a5538', { ...WOOD, m: true }, BRASS),
  ),
  it_jewellery_box_white: item(
    'Decor',
    'Jewellery box, white lacquer 23 x 17',
    'trinket dresser keepsake chest',
    jewelleryBox('#ece9e1', '#f4f1ea', { tex: 'paint', rough: 0.3 }, '#c9b68a'),
  ),
  it_terrarium_geometric: item(
    'Decor',
    'Terrarium, glass and black frame 21 x 24',
    'mini garden moss succulent plants glasshouse',
    terrariumGeo(),
  ),
  it_terrarium_jar: item(
    'Decor',
    'Terrarium, glass jar with cork lid 17 x 23',
    'mini garden moss ecosystem bottle plants',
    terrariumJar(),
  ),
  it_box_lidded_wood: item(
    'Decor',
    'Lidded box, oak 31 x 21 x 13',
    'storage keepsake trinket chest',
    woodBox('#b98a55', { ...WOOD, m: true }, 0.3, 0.2, 0.14),
  ),
  it_box_lidded_walnut_small: item(
    'Decor',
    'Lidded box, walnut 21 x 15 x 10',
    'storage keepsake trinket chest',
    woodBox('#6b4a32', { ...WOOD, m: true }, 0.2, 0.14, 0.1),
  ),
  it_box_lidded_linen: item(
    'Decor',
    'Lidded storage box, linen 31 x 23 x 16',
    'fabric organiser shelf',
    woodBox('#c9bfa8', FAB, 0.3, 0.22, 0.17),
  ),
  it_canister_ceramic: item(
    'Decor',
    'Ceramic canister with wooden lid 14 x 23',
    'jar storage kitchen cookie tea coffee',
    canister(),
  ),
  it_tray_seagrass_40x30: item(
    'Decor',
    'Seagrass tray 40 x 30',
    'woven rattan serving ottoman natural',
    seagrassTray(),
  ),
};
