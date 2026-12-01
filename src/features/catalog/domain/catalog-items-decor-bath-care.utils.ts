import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import {
  b,
  CHROME,
  cy,
  dishProfile,
  FAB,
  flame,
  GLASS,
  item,
  MATT,
  PLASTIC,
  sp,
  turned,
  WAX,
  WOOD,
  type Opt,
} from './catalog-items-decor-kit.utils';

// Bathroom storage and care pieces: toilet rolls, toiletry bottles, a bath caddy and glass jars.

/** Toilet roll: paper, with the cardboard core showing 1 mm at each end. */
const roll = (x: number, y: number, z: number): Part[] => [
  cy(x, y + 0.05, z, 0.11, 0.1, '#f6f4ee', { ...MATT, bevel: 0.002 }),
  cy(x, y + 0.05, z, 0.042, 0.102, '#a58a5e', { ...MATT, bevel: 0, detail: 2 }),
];

const rollStand = (pole: string, o: Opt): Part[] => [
  turned(
    0,
    0,
    0,
    [
      [0.07, 0],
      [0.07, 0.01],
      [0.03, 0.02],
      [0.01, 0.03],
    ],
    pole,
    o,
  ),
  cy(0, 0.17, 0, 0.012, 0.28, pole, o),
  sp(0, 0.315, 0, 0.034, pole, o),
  ...roll(0, 0.02, 0),
  ...roll(0, 0.12, 0),
];

const rollBasket = (): Part[] => [
  turned(0, 0, 0, dishProfile(0.13, 0.09, 0.008, 0.01), '#c9a46b', { ...WOOD, bevel: 0 }),
  ...[0, 120, 240].flatMap((deg) => {
    const a = (deg * Math.PI) / 180;
    return roll(0.062 * Math.cos(a), 0.012, 0.062 * Math.sin(a));
  }),
];

const bottle = (
  x: number,
  h: number,
  r: number,
  c: string,
  o: Opt,
  cap: string,
  label: string,
  flip: boolean,
): Part[] => [
  turned(
    x,
    0,
    0,
    [
      [r * 0.9, 0],
      [r, 0.008],
      [r, h * 0.82],
      [r * 0.5, h * 0.92],
      [r * 0.45, h],
    ],
    c,
    { bevel: 0, ...o },
  ),
  flip
    ? b(x, h + 0.012, 0, r * 0.95, 0.024, r * 0.7, cap, { ...PLASTIC, bevel: 0.004 })
    : cy(x, h + 0.02, 0, r * 0.85, 0.04, cap, { ...PLASTIC, bevel: 0.002 }),
  b(x, h * 0.45, r + 0.0005, r * 1.5, h * 0.4, 0.001, label, { ...MATT, bevel: 0, detail: 2 }),
];

const trio = (a: [string, string, string], caps: [string, string, string]): Part[] => [
  ...bottle(-0.06, 0.2, 0.03, a[0], { ...PLASTIC, rough: 0.35 }, caps[0], '#efe9dc', false),
  ...bottle(0.0, 0.17, 0.034, a[1], { ...GLASS }, caps[1], '#efe9dc', false),
  ...bottle(0.07, 0.19, 0.032, a[2], { ...PLASTIC, rough: 0.35 }, caps[2], '#efe9dc', true),
];

const caddy = (): Part[] => {
  const bam = { ...WOOD, bevel: 0.003 };
  const glass = turned(
    0.08,
    0.0325,
    0,
    [
      [0.03, 0],
      [0.003, 0.003],
      [0.003, 0.07],
      [0.03, 0.09],
      [0.04, 0.12],
      [0.038, 0.16],
      [0.035, 0.16],
      [0.036, 0.12],
      [0.028, 0.095],
      [0, 0.09],
    ],
    '#dfeaf0',
    { ...GLASS, bevel: 0 },
  );
  return [
    ...[-1, 1].map((s) =>
      b(0, 0.013, s * 0.065, 0.76, 0.026, 0.022, '#c9a46b', { ...bam, m: true }),
    ),
    ...[-0.06, -0.03, 0, 0.03, 0.06].map((z) =>
      b(0, 0.0265, z, 0.58, 0.012, 0.022, '#d1b07a', { ...bam, m: true }),
    ),
    b(-0.2, 0.0475, 0.0, 0.17, 0.03, 0.12, '#2f4a5c', {
      tex: 'leather',
      rough: 0.55,
      bevel: 0.002,
      r: [0, 0.12, 0],
    }),
    turned(
      -0.05,
      0.0325,
      0,
      [
        [0.035, 0],
        [0.034, 0.08],
        [0.031, 0.09],
      ],
      '#f1eee6',
      { ...WAX, bevel: 0 },
    ),
    ...flame(-0.05, 0.1225, 0),
    glass,
    cy(0.24, 0.07, 0, 0.075, 0.22, '#e9e2d3', { ...FAB, bevel: 0.01, r: [0, 0, Math.PI / 2] }),
  ];
};

const jar = (glass: string, fill: string, lid: string, lidO: Opt, h: number): Part[] => [
  turned(0, 0, 0, dishProfile(0.055, h, 0.004, 0.008), glass, { ...GLASS, bevel: 0 }),
  cy(0, 0.008 + (h - 0.03) / 2, 0, 0.104, h - 0.03, fill, { ...MATT, bevel: 0 }),
  cy(0, h + 0.009, 0, 0.116, 0.018, lid, { bevel: 0.003, ...lidO }),
];

export const ITEMS_DECOR_BATH_CARE: Record<string, Def> = {
  it_bath_roll_stand_chrome: item(
    'Bathroom',
    'Toilet roll stand, chrome with two rolls 14 x 34',
    'paper holder toilet wc tissue',
    rollStand('#b8bcc2', CHROME),
  ),
  it_bath_roll_stand_black: item(
    'Bathroom',
    'Toilet roll stand, black with two rolls 14 x 34',
    'paper holder toilet wc tissue',
    rollStand('#26282c', { tex: 'metal', metal: 0.85, rough: 0.45 }),
  ),
  it_bath_roll_basket: item(
    'Bathroom',
    'Basket with three toilet rolls 26 x 12',
    'paper storage toilet wc tissue spare',
    rollBasket(),
  ),
  it_bath_bottles_spa: item(
    'Bathroom',
    'Shampoo, lotion and gel bottles, spa white',
    'toiletries shower trio set',
    trio(['#f1eee6', '#b8722e', '#e9e2d3'], ['#9fb39a', '#b99a4e', '#9fb39a']),
  ),
  it_bath_bottles_bold: item(
    'Bathroom',
    'Shampoo, lotion and gel bottles, blue and green',
    'toiletries shower trio set',
    trio(['#2e6da4', '#3f8f5a', '#e0a82e'], ['#f4f1ea', '#f4f1ea', '#f4f1ea']),
  ),
  it_bath_caddy_tray: item(
    'Bathroom',
    'Bath caddy, bamboo with book, candle, glass and towel 76 x 16',
    'tub tray bathtub relax spa',
    caddy(),
  ),
  it_bath_jar_salts: item(
    'Bathroom',
    'Bath salts jar with wooden lid, pink 12 x 14',
    'apothecary spa glass storage',
    jar('#dfeaf0', '#e6a8b8', '#c9a46b', { ...WOOD }, 0.12),
  ),
  it_bath_jar_cotton: item(
    'Bathroom',
    'Cotton pad jar with glass lid 12 x 13',
    'apothecary vanity glass storage',
    jar('#dfeaf0', '#f6f4ee', '#dfeaf0', { ...GLASS, bevel: 0 }, 0.11),
  ),
};
