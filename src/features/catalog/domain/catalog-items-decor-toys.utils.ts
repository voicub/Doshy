import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import {
  b,
  ell,
  BLACK,
  cy,
  FAB,
  item,
  MATT,
  PLASTIC,
  sp,
  turned,
  WOOD,
  type Opt,
} from './catalog-items-decor-kit.utils';

// Toys: die-cast cars, a rag doll, balls, a wooden train, stacking rings, alphabet blocks and a bath duck.

const HALF_PI = Math.PI / 2;
/** A wheel turning about z (the axle runs across the car): tyre and hub. */
const wheel = (x: number, y: number, z: number, dia: number, hub = '#cfd2d6'): Part[] => [
  cy(x, y, z, dia, 0.012, BLACK, { tex: 'rubber', rough: 0.9, r: [HALF_PI, 0, 0] }),
  cy(x, y, z + (z > 0 ? 0.0065 : -0.0065), dia * 0.5, 0.002, hub, {
    tex: 'metal',
    metal: 1,
    rough: 0.3,
    detail: 2,
    r: [HALF_PI, 0, 0],
  }),
];
const GLASS_DARK = '#2b3a46';
const PAINT: Opt = { tex: 'paint', rough: 0.25, bevel: 0.006 };

const car = (c: string, label: string): Def =>
  item('Decor', label, 'toy vehicle diecast model kids', [
    b(0, 0.028, 0, 0.15, 0.022, 0.065, c, PAINT),
    b(-0.008, 0.0475, 0, 0.075, 0.019, 0.056, c, PAINT),
    b(-0.008, 0.0475, 0, 0.077, 0.013, 0.0575, GLASS_DARK, { rough: 0.08, bevel: 0, detail: 1 }),
    b(0.0755, 0.03, 0, 0.002, 0.008, 0.045, '#f2d56b', { detail: 2 }),
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].flatMap((sz) => wheel(sx * 0.048, 0.017, sz * 0.033, 0.034)),
    ),
  ]);

const truck = (): Def =>
  item('Decor', 'Toy dump truck, yellow 21 x 10', 'toy vehicle construction digger kids', [
    b(0, 0.033, 0, 0.21, 0.026, 0.08, '#2b2c30', PLASTIC),
    b(0.075, 0.068, 0, 0.06, 0.05, 0.078, '#e6b422', PAINT),
    b(0.085, 0.074, 0, 0.04, 0.025, 0.08, GLASS_DARK, { rough: 0.08, bevel: 0, detail: 1 }),
    b(-0.03, 0.072, 0, 0.13, 0.04, 0.08, '#d9a02c', { ...PAINT, r: [0, 0, 0.08] }),
    ...[-1, 1].map((s) =>
      b(-0.03, 0.095, s * 0.0405, 0.13, 0.02, 0.002, '#c08a1f', { detail: 1, r: [0, 0, 0.08] }),
    ),
    ...[-0.075, -0.04, 0.07].flatMap((x) =>
      [-1, 1].flatMap((sz) => wheel(x, 0.02, sz * 0.043, 0.04)),
    ),
  ]);

function doll(): Def {
  const skin = '#e8c4a0';
  const dress = '#c46a8a';
  return item('Decor', 'Rag doll, standing 21 x 33', 'toy girl cloth kids soft', [
    ...[-1, 1].flatMap((s) => [
      cy(s * 0.02, 0.05, 0, 0.022, 0.1, '#f4f1ea', { ...FAB, bevel: 0 }),
      b(s * 0.02, 0.01, 0.01, 0.032, 0.02, 0.05, '#7a3b2e', {
        tex: 'leather',
        rough: 0.6,
        bevel: 0.004,
      }),
    ]),
    turned(
      0,
      0.09,
      0,
      [
        [0.075, 0],
        [0.065, 0.05],
        [0.04, 0.11],
        [0.03, 0.15],
      ],
      dress,
      { ...FAB, bevel: 0 },
    ),
    ...[-1, 1].flatMap((s) => [
      cy(s * 0.065, 0.2, 0, 0.022, 0.1, dress, { ...FAB, bevel: 0, r: [0, 0, s * 0.55] }),
      sp(s * 0.092, 0.157, 0, 0.026, skin, { ...MATT, bevel: 0 }),
    ]),
    cy(0, 0.245, 0, 0.026, 0.02, skin, MATT),
    sp(0, 0.275, 0, 0.08, skin, { ...MATT, bevel: 0 }),
    sp(0, 0.285, -0.012, 0.088, '#6b3f22', { ...FAB, bevel: 0 }),
    ...[-1, 1].flatMap((s) => [
      cy(s * 0.045, 0.235, 0.005, 0.02, 0.07, '#6b3f22', { ...FAB, bevel: 0 }),
      sp(s * 0.026, 0.275, 0.034, 0.008, BLACK, { detail: 2 }),
      sp(s * 0.034, 0.262, 0.03, 0.014, '#e8a0a0', { detail: 2 }),
    ]),
    sp(0, 0.262, 0.04, 0.008, '#c47a7a', { detail: 2 }),
  ]);
}

const playBall = (label: string, c: string, band: string): Def =>
  item('Decor', label, 'toy beach pool kids rubber', [
    sp(0, 0.1, 0, 0.198, c, { ...PLASTIC, bevel: 0, rough: 0.35 }),
    cy(0, 0.1, 0, 0.2, 0.05, band, { ...PLASTIC, bevel: 0 }),
  ]);

const football = (): Part[] => {
  const dirs: [number, number, number][] = [
    [0, 1, 0],
    [0.94, 0.33, 0],
    [-0.3, 0.33, 0.9],
    [-0.3, 0.33, -0.9],
    [0.3, -0.5, 0.8],
    [0.3, -0.5, -0.8],
    [-0.9, -0.45, 0.1],
  ];
  return [
    sp(0, 0.11, 0, 0.22, '#f4f1ea', { ...PLASTIC, bevel: 0, rough: 0.5 }),
    ...dirs.map(([x, y, z]) => {
      const n = Math.hypot(x, y, z);
      return sp((x / n) * 0.092, 0.11 + (y / n) * 0.092, (z / n) * 0.092, 0.045, '#26282c', {
        ...PLASTIC,
        detail: 1,
      });
    }),
  ];
};

function train(): Part[] {
  const w = { ...WOOD, bevel: 0.004 };
  const wagon = (x: number, c: string, load: string): Part[] => [
    b(x, 0.035, 0, 0.085, 0.034, 0.05, c, w),
    b(x, 0.058, 0, 0.075, 0.012, 0.045, load, { ...w, detail: 1 }),
    ...[-1, 1].flatMap((s) =>
      [-1, 1].flatMap((z) => wheel(x + s * 0.028, 0.014, z * 0.029, 0.028, '#b8683f')),
    ),
  ];
  return [
    cy(0.05, 0.052, 0, 0.044, 0.085, '#c0392b', { ...w, r: [0, 0, HALF_PI] }),
    b(0.0, 0.058, 0, 0.045, 0.06, 0.048, '#2f5d8a', w),
    b(0.0, 0.092, 0, 0.055, 0.008, 0.056, '#c0392b', w),
    cy(0.07, 0.1, 0, 0.016, 0.034, '#26282c', w),
    b(0.025, 0.03, 0, 0.145, 0.02, 0.046, '#26282c', w),
    ...[-1, 1].flatMap((s) =>
      [-1, 1].flatMap((z) => wheel(0.025 + s * 0.04, 0.015, z * 0.029, 0.03, '#e6b422')),
    ),
    ...wagon(-0.09, '#e6b422', '#8a5a3a'),
    ...wagon(-0.185, '#3f8f5a', '#c0392b'),
    ...[-0.0475, -0.1425].map((x) => b(x, 0.032, 0, 0.012, 0.006, 0.01, '#8a6a4a', { detail: 2 })),
  ];
}

const rings = (): Part[] => {
  const cols = ['#c0392b', '#e8892b', '#f2d56b', '#3f8f5a', '#2e6da4'];
  let y = 0.02;
  return [
    cy(0, 0.01, 0, 0.13, 0.02, '#8a5a3a', { ...WOOD, bevel: 0.004 }),
    cy(0, 0.1, 0, 0.016, 0.2, '#b98a55', { ...WOOD, bevel: 0.002 }),
    ...cols.flatMap((c, i) => {
      const r = 0.058 - i * 0.008;
      const at = y;
      y += 0.03;
      return [
        turned(
          0,
          at,
          0,
          [
            [0, 0],
            [r - 0.012, 0],
            [r, 0.01],
            [r, 0.02],
            [r - 0.012, 0.03],
            [0, 0.03],
          ],
          c,
          { ...PLASTIC, bevel: 0 },
        ),
      ];
    }),
    sp(0, y + 0.016, 0, 0.044, '#c0392b', { ...PLASTIC, bevel: 0 }),
  ];
};

const alphabet = (): Part[] => {
  const cols = ['#d3563a', '#4a9ad9', '#d9a02c', '#5b9a5e', '#8f5fb0', '#f1eee6'];
  const at: [number, number, number, number][] = [
    [-0.044, 0, 0.0, 0.1],
    [0.0, 0, 0.004, -0.05],
    [0.046, 0, -0.002, 0.08],
    [-0.022, 1, 0.0, -0.08],
    [0.024, 1, 0.002, 0.1],
    [0.0, 2, 0.0, 0.04],
  ];
  return at.flatMap(([x, row, z, ry], i) => [
    b(x, 0.02 + row * 0.04, z, 0.04, 0.04, 0.04, cols[i], { ...WOOD, bevel: 0.003, r: [0, ry, 0] }),
    b(
      x + 0.0215 * Math.sin(ry),
      0.02 + row * 0.04,
      z + 0.0215 * Math.cos(ry),
      0.02,
      0.02,
      0.002,
      i === 5 ? '#d3563a' : '#f4f1ea',
      { ...MATT, detail: 2, r: [0, ry, 0] },
    ),
  ]);
};

const duck = (): Part[] => [
  ell(0, 0.03, 0, 0.1, 0.06, 0.075, '#f2c314', { ...PLASTIC, bevel: 0, rough: 0.3 }),
  ell(0.032, 0.073, 0, 0.055, 0.052, 0.052, '#f2c314', { ...PLASTIC, bevel: 0, rough: 0.3 }),
  ell(-0.05, 0.047, 0, 0.04, 0.035, 0.03, '#f2c314', { ...PLASTIC, bevel: 0, rough: 0.3 }),
  b(0.062, 0.07, 0, 0.026, 0.008, 0.03, '#e8802b', { ...PLASTIC, bevel: 0.002 }),
  ...[-1, 1].flatMap((s) => [
    sp(0.045, 0.082, s * 0.02, 0.008, BLACK, { detail: 2 }),
    ell(-0.005, 0.038, s * 0.036, 0.05, 0.03, 0.01, '#e8b410', { ...PLASTIC, detail: 1 }),
  ]),
];

export const ITEMS_DECOR_TOYS: Record<string, Def> = {
  it_toy_car_red: car('#c0392b', 'Toy car, red 15 x 6'),
  it_toy_car_blue: car('#2e6da4', 'Toy car, blue 15 x 6'),
  it_toy_truck_yellow: truck(),
  it_toy_doll_rag: doll(),
  it_toy_ball_beach: playBall('Play ball, red and white 20', '#c0392b', '#f4f1ea'),
  it_toy_ball_blue: playBall('Play ball, blue and yellow 20', '#2e6da4', '#f2d56b'),
  it_toy_football: item('Decor', 'Football 22', 'soccer ball sport kids', football()),
  it_toy_train_wooden: item(
    'Decor',
    'Wooden train, engine and two wagons 33',
    'toy locomotive kids',
    train(),
  ),
  it_toy_stacking_rings: item(
    'Decor',
    'Stacking rings, five colours 13 x 21',
    'toy baby tower kids',
    rings(),
  ),
  it_toy_blocks_alphabet: item(
    'Decor',
    'Alphabet blocks, pyramid of six',
    'toy wooden cubes letters kids',
    alphabet(),
  ),
  it_toy_duck_bath: item(
    'Bathroom',
    'Rubber duck, yellow 15 x 10',
    'bath toy bathtub kids',
    duck(),
  ),
};
