import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import {
  b,
  ell,
  CERAMIC,
  CHROME,
  cy,
  dishProfile,
  GLASS,
  item,
  MATT,
  PLASTIC,
  sp,
  STEEL,
  turned,
  WOOD,
  type Opt,
} from './catalog-items-decor-kit.utils';

// Counter pieces that read as decor: boards with food, mills, oil bottles, a spice rack, a roll stand and a utensil crock. No appliances, mugs or sinks.

const kitchen = (label: string, tags: string, parts: Part[]): Def =>
  item('Kitchen & dining', label, tags, parts);
const BOARD = { ...WOOD, bevel: 0.004, m: true } as const;
const CRUST = { ...MATT, rough: 0.8, bevel: 0 } as const;

const knife = (x: number, z: number, ry: number, len: number, y: number): Part[] => [
  b(x, y, z, len, 0.002, 0.028, '#c9ced1', { ...STEEL, bevel: 0.0005, r: [0, ry, 0] }),
  b(
    x - (len / 2 + 0.05) * Math.cos(ry),
    y + 0.007,
    z + (len / 2 + 0.05) * Math.sin(ry),
    0.1,
    0.016,
    0.018,
    '#26282c',
    { ...PLASTIC, bevel: 0.004, r: [0, ry, 0] },
  ),
];

const breadBoard = (): Part[] => [
  b(0, 0.013, 0, 0.44, 0.026, 0.26, '#b98a55', BOARD),
  ell(-0.07, 0.07, -0.03, 0.25, 0.092, 0.11, '#c98a48', { ...CRUST, r: [0, 0.1, 0] }),
  ...[-0.08, -0.02, 0.04].map((x) =>
    b(x - 0.07, 0.105, -0.03, 0.02, 0.003, 0.07, '#e3b97a', { detail: 1, r: [0, 0.1, 0.5] }),
  ),
  ...[0.13, 0.17].flatMap((x, i) => [
    ell(x, 0.07, 0.02 + i * 0.01, 0.014, 0.095, 0.1, '#c98a48', { ...CRUST, r: [0, 0.2, 0] }),
    ell(x + 0.0065, 0.07, 0.02 + i * 0.01, 0.003, 0.085, 0.09, '#ecd29d', {
      ...CRUST,
      r: [0, 0.2, 0],
    }),
  ]),
  ...knife(-0.02, 0.085, 0.1, 0.2, 0.0275),
];

const cheeseBoard = (): Part[] => {
  const grapes: [number, number, number][] = [
    [0, 0, 0],
    [0.02, 0.006, 0.004],
    [-0.018, 0.008, 0.006],
    [0.008, 0.026, 0.002],
    [0.036, 0.024, 0.01],
    [-0.006, 0.05, 0.004],
    [0.022, 0.05, 0.002],
    [-0.024, 0.03, -0.004],
    [0.01, 0.072, 0.006],
  ];
  return [
    cy(0, 0.009, 0, 0.34, 0.018, '#6b4a32', BOARD),
    b(-0.06, 0.04, -0.03, 0.13, 0.044, 0.07, '#f0c85a', { ...MATT, bevel: 0.002, r: [0, 0.25, 0] }),
    cy(0.07, 0.034, -0.06, 0.08, 0.032, '#f4f1ea', { ...MATT, bevel: 0.004 }),
    cy(0.07, 0.034, -0.06, 0.084, 0.006, '#d8c9a8', { ...MATT, bevel: 0, detail: 2 }),
    ...grapes.map(([x, y, z]) =>
      sp(0.1 + x, 0.028 + y, 0.06 + z, 0.022, '#5a2f6b', { ...CERAMIC, rough: 0.35 }),
    ),
    ...[0, 1, 2, 3].map((i) =>
      b(-0.07 + i * 0.012, 0.021 + i * 0.006, 0.09, 0.055, 0.006, 0.055, '#d9b56a', {
        ...MATT,
        bevel: 0.001,
        r: [0, 0.3 * i - 0.4, 0],
      }),
    ),
  ];
};

const mill = (x: number, c: string, o: Opt, cap: string): Part[] => [
  turned(
    x,
    0,
    0,
    [
      [0.026, 0],
      [0.032, 0.012],
      [0.028, 0.08],
      [0.022, 0.12],
      [0.02, 0.15],
    ],
    c,
    { bevel: 0, ...o },
  ),
  cy(x, 0.158, 0, 0.042, 0.018, cap, CHROME),
  sp(x, 0.18, 0, 0.026, c, { bevel: 0, ...o }),
];

const oilBottle = (x: number, h: number, r: number, c: string, oil: string): Part[] => [
  turned(
    x,
    0,
    0,
    [
      [r, 0],
      [r, h * 0.6],
      [r * 0.4, h * 0.82],
      [r * 0.32, h * 0.96],
      [r * 0.4, h],
    ],
    c,
    { ...GLASS, bevel: 0 },
  ),
  turned(
    x,
    0.006,
    0,
    [
      [r - 0.004, 0],
      [r - 0.004, h * 0.55],
      [r * 0.3, h * 0.72],
    ],
    oil,
    { ...MATT, rough: 0.2, bevel: 0 },
  ),
  cy(x, h + 0.012, 0, r * 0.55, 0.024, '#26282c', { ...PLASTIC, bevel: 0.002 }),
  b(x, h * 0.35, r + 0.0005, r * 1.4, h * 0.3, 0.001, '#efe9dc', { ...MATT, bevel: 0, detail: 2 }),
];

const cruet = (): Part[] => [
  b(0, 0.006, 0, 0.17, 0.012, 0.075, '#b8bcc2', { ...CHROME, bevel: 0.002 }),
  ...[-0.04, 0.04].flatMap((x, i) =>
    oilBottle(x, 0.2, 0.027, i ? '#7a2f2f' : '#5a7a3a', i ? '#8a2f3a' : '#c8b04a').map((p) => ({
      ...p,
      p: [p.p[0], p.p[1] + 0.012, p.p[2]] as [number, number, number],
    })),
  ),
  ...[-0.065, 0.065].map((x) =>
    b(x, 0.1, 0, 0.004, 0.18, 0.004, '#b8bcc2', { ...CHROME, bevel: 0 }),
  ),
  b(0, 0.19, 0, 0.134, 0.004, 0.004, '#b8bcc2', { ...CHROME, bevel: 0 }),
  b(0, 0.11, 0, 0.02, 0.006, 0.006, '#b8bcc2', { ...CHROME, bevel: 0, detail: 2 }),
];

const SPICES = [
  '#b8362e',
  '#e0b13a',
  '#5f7a3a',
  '#26282c',
  '#8a5a3a',
  '#c9985a',
  '#f4f1ea',
  '#d9533a',
];
const spiceJar = (x: number, y: number, z: number, c: string): Part[] => [
  cy(x, y + 0.036, z, 0.046, 0.072, '#dfeaf0', { ...GLASS, bevel: 0 }),
  cy(x, y + 0.033, z, 0.04, 0.062, c, { ...MATT, rough: 0.95, bevel: 0 }),
  cy(x, y + 0.078, z, 0.048, 0.012, '#26282c', { ...PLASTIC, bevel: 0.001 }),
];

const spiceRack = (): Part[] => [
  b(0, 0.01, 0, 0.32, 0.02, 0.13, '#b98a55', BOARD),
  b(0, 0.05, -0.035, 0.32, 0.06, 0.06, '#b98a55', BOARD),
  ...[-1, 1].map((s) => b(s * 0.1625, 0.07, 0, 0.012, 0.1, 0.13, '#a47a48', BOARD)),
  ...[0, 1, 2, 3].flatMap((i) => [
    ...spiceJar(-0.105 + i * 0.07, 0.02, 0.035, SPICES[i]),
    ...spiceJar(-0.105 + i * 0.07, 0.08, -0.035, SPICES[i + 4]),
  ]),
];

const lazySusan = (): Part[] => [
  cy(0, 0.012, 0, 0.34, 0.024, '#b98a55', BOARD),
  ...SPICES.slice(0, 6).flatMap((c, i) => {
    const a = (i * Math.PI) / 3;
    return spiceJar(0.105 * Math.cos(a), 0.024, 0.105 * Math.sin(a), c);
  }),
];

const rollStand = (): Part[] => [
  turned(
    0,
    0,
    0,
    [
      [0.08, 0],
      [0.08, 0.012],
      [0.03, 0.022],
      [0.01, 0.03],
    ],
    '#b8bcc2',
    CHROME,
  ),
  cy(0, 0.17, 0, 0.012, 0.28, '#b8bcc2', CHROME),
  sp(0, 0.325, 0, 0.034, '#b8bcc2', CHROME),
  cy(0, 0.165, 0, 0.12, 0.26, '#f6f4ee', { ...MATT, bevel: 0.002 }),
  ...[0.06, 0.13, 0.2, 0.27].map((y) =>
    cy(0, y + 0.03, 0, 0.122, 0.012, '#d9d4c6', { ...MATT, bevel: 0, detail: 2 }),
  ),
];

const crock = (): Part[] => {
  const lean = (x: number, z: number, a: number, len: number, c: string, o: Opt): Part =>
    cy(
      x + ((len - 0.03) / 2) * Math.sin(a),
      0.03 + ((len - 0.03) / 2) * Math.cos(a),
      z,
      0.014,
      len - 0.03,
      c,
      { ...o, r: [0, 0, -a] },
    );
  const top = (a: number, len: number) => [
    (len - 0.03) * Math.sin(a),
    0.03 + (len - 0.03) * Math.cos(a),
  ];
  const [sx, sy] = top(-0.2, 0.27);
  const [fx, fy] = top(0.1, 0.26);
  const [wx, wy] = top(0.22, 0.25);
  return [
    turned(0, 0, 0, dishProfile(0.065, 0.15, 0.006, 0.012), '#e9e2d3', { ...CERAMIC, bevel: 0 }),
    lean(-0.02, 0.0, -0.2, 0.27, '#b98a55', WOOD),
    ell(-0.02 + sx, sy + 0.03, 0, 0.05, 0.075, 0.014, '#b98a55', { ...WOOD, r: [0, 0, 0.2] }),
    lean(0.0, 0.015, 0.1, 0.26, '#26282c', PLASTIC),
    b(fx, fy + 0.04, 0.015, 0.07, 0.08, 0.008, '#c0392b', {
      ...PLASTIC,
      bevel: 0.002,
      r: [0, 0, -0.1],
    }),
    lean(0.02, -0.015, 0.22, 0.25, '#b8bcc2', STEEL),
    ell(0.02 + wx + 0.008, wy + 0.04, -0.015, 0.045, 0.085, 0.045, '#c9ced1', {
      ...STEEL,
      r: [0, 0, -0.22],
    }),
  ];
};

export const ITEMS_DECOR_KITCHEN: Record<string, Def> = {
  it_kitchen_board_bread: kitchen(
    'Cutting board with bread loaf, slices and knife 44 x 26',
    'wooden chopping bread counter styling',
    breadBoard(),
  ),
  it_kitchen_board_cheese: kitchen(
    'Round cheese board with cheese, grapes and crackers 34',
    'wooden platter charcuterie serving',
    cheeseBoard(),
  ),
  it_kitchen_mills_wood: kitchen(
    'Salt and pepper mills, wood 15 x 20',
    'grinder shaker seasoning table',
    [...mill(-0.04, '#6b4a32', WOOD, '#b8bcc2'), ...mill(0.04, '#b98a55', WOOD, '#b8bcc2')],
  ),
  it_kitchen_mills_acrylic: kitchen(
    'Salt and pepper mills, clear with chrome tops 15 x 20',
    'grinder shaker seasoning table',
    [...mill(-0.04, '#dfeaf0', GLASS, '#b8bcc2'), ...mill(0.04, '#dfeaf0', GLASS, '#b8bcc2')],
  ),
  it_kitchen_oil_bottle: kitchen(
    'Olive oil bottle, green glass 7 x 30',
    'cooking dispenser counter',
    oilBottle(0, 0.27, 0.035, '#5a7a3a', '#c8b04a'),
  ),
  it_kitchen_oil_vinegar_cruet: kitchen(
    'Oil and vinegar cruet set on a chrome stand 17 x 24',
    'cooking dispensers condiment table',
    cruet(),
  ),
  it_kitchen_spice_rack: kitchen(
    'Spice rack with eight jars, oak 34 x 13 x 17',
    'herbs seasoning counter shelf organiser',
    spiceRack(),
  ),
  it_kitchen_spice_lazy_susan: kitchen(
    'Spice turntable with six jars 34',
    'herbs seasoning counter organiser carousel',
    lazySusan(),
  ),
  it_kitchen_roll_stand: kitchen(
    'Kitchen roll stand, chrome 16 x 35',
    'paper towel holder counter dispenser',
    rollStand(),
  ),
  it_kitchen_utensil_crock: kitchen(
    'Utensil crock with spoon, spatula and whisk 21 x 35',
    'cooking tools holder counter pot',
    crock(),
  ),
};
