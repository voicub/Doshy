import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import {
  b,
  ell,
  bowlProfile,
  BRASS,
  BRASS_OPT,
  CERAMIC,
  cy,
  GLASS,
  item,
  sp,
  turned,
  WOOD,
  BLACK,
  MATT,
} from './catalog-items-decor-kit.utils';

// Ornaments: figurines, sculptures and desk curios. Each is one small object, 10 to 35 cm tall.

const STONEY = { tex: 'stone', rough: 0.8 } as const;

function cat(label: string, tags: string, c: string, eye: string): Def {
  const mat = { ...CERAMIC, bevel: 0 };
  return item('Decor', label, tags, [
    turned(
      0,
      0,
      0,
      [
        [0.04, 0],
        [0.058, 0.02],
        [0.06, 0.07],
        [0.045, 0.125],
        [0.032, 0.15],
      ],
      c,
      mat,
    ),
    ell(0, 0.19, 0.005, 0.085, 0.075, 0.08, c, mat),
    ...[-1, 1].map((s) =>
      b(s * 0.028, 0.232, 0.002, 0.026, 0.03, 0.012, c, { ...mat, r: [0, 0, -s * 0.25] }),
    ),
    cy(0.062, 0.07, -0.025, 0.026, 0.12, c, { ...mat, r: [0, 0, -0.35] }),
    ...[-1, 1].map((s) => sp(s * 0.02, 0.195, 0.04, 0.01, eye, { detail: 2 })),
    sp(0, 0.18, 0.047, 0.012, '#d98a8a', { detail: 2 }),
  ]);
}

function rabbit(): Def {
  const mat = { ...CERAMIC, rough: 0.5, bevel: 0 };
  const c = '#e8e0d0';
  return item('Decor', 'Ceramic rabbit, speckled 10 x 25', 'figurine bunny animal easter', [
    ell(0, 0.055, 0, 0.1, 0.1, 0.13, c, mat),
    ell(0, 0.125, 0.045, 0.07, 0.065, 0.07, c, mat),
    ...[-1, 1].map((s) =>
      ell(s * 0.017, 0.2, 0.04, 0.022, 0.09, 0.014, c, { ...mat, r: [0, 0, -s * 0.1] }),
    ),
    sp(0, 0.065, -0.07, 0.03, '#f4f1ea', mat),
    ...[-1, 1].map((s) => sp(s * 0.026, 0.13, 0.078, 0.009, BLACK, { detail: 2 })),
    ...[0.3, 0.55, 0.8].map((v, i) =>
      sp(-0.03 + i * 0.03, 0.04 + v * 0.07, 0.057, 0.008, '#8a7a66', { detail: 2 }),
    ),
  ]);
}

const sculpture = (): Part[] => [
  cy(0, 0.01, 0, 0.12, 0.02, '#26282c', { ...STONEY, rough: 0.2 }),
  ell(0, 0.09, 0, 0.1, 0.14, 0.09, '#c9714b', { ...CERAMIC, rough: 0.7 }),
  ell(0.012, 0.205, 0, 0.08, 0.1, 0.08, '#e9e0cf', { ...CERAMIC, rough: 0.7 }),
  ell(-0.006, 0.295, 0, 0.055, 0.085, 0.055, '#26282c', { ...CERAMIC, rough: 0.7 }),
];

const bird = (): Part[] => [
  cy(0, 0.006, 0, 0.09, 0.012, '#6b4a32', { ...WOOD, bevel: 0.002 }),
  ...[-1, 1].map((s) => cy(s * 0.012, 0.04, 0, 0.004, 0.056, BRASS, BRASS_OPT)),
  ell(0, 0.092, 0, 0.115, 0.058, 0.05, BRASS, { ...BRASS_OPT, r: [0, 0, 0.3] }),
  sp(0.058, 0.126, 0, 0.038, BRASS, BRASS_OPT),
  b(0.083, 0.124, 0, 0.032, 0.008, 0.008, BRASS, { ...BRASS_OPT, r: [0, 0, -0.2] }),
  b(-0.07, 0.07, 0, 0.07, 0.012, 0.03, BRASS, { ...BRASS_OPT, r: [0, 0, 0.45] }),
  sp(0.062, 0.133, 0.017, 0.006, BLACK, { detail: 2 }),
];

const globe = (): Part[] => {
  const arc = [-70, -45, -20, 5, 30, 55].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return cy(-0.096 * Math.cos(a), 0.125 + 0.096 * Math.sin(a), 0, 0.007, 0.045, BRASS, {
      ...BRASS_OPT,
      r: [0, 0, -a],
    });
  });
  const land: [number, number, number][] = [
    [-0.03, 0.15, 0.062],
    [0.045, 0.1, 0.06],
    [0.0, 0.07, 0.05],
    [0.055, 0.165, 0.035],
    [-0.05, 0.11, 0.058],
  ];
  return [
    turned(
      0,
      0,
      0,
      [
        [0.05, 0],
        [0.05, 0.008],
        [0.02, 0.016],
        [0.012, 0.05],
      ],
      BRASS,
      BRASS_OPT,
    ),
    sp(0, 0.125, 0, 0.16, '#3e78a8', { ...CERAMIC, rough: 0.35 }),
    ...land.map(([x, y, z]) => ell(x, y, z, 0.05, 0.04, 0.03, '#d9c48a', { ...MATT, detail: 1 })),
    ...arc,
  ];
};

const hourglass = (): Part[] => [
  cy(0, 0.006, 0, 0.1, 0.012, '#6b4a32', { ...WOOD, bevel: 0.002, m: true }),
  cy(0, 0.194, 0, 0.1, 0.012, '#6b4a32', { ...WOOD, bevel: 0.002, m: true }),
  ...[0, 120, 240].map((deg) => {
    const a = (deg * Math.PI) / 180;
    return cy(0.043 * Math.cos(a), 0.1, 0.043 * Math.sin(a), 0.008, 0.176, '#6b4a32', {
      ...WOOD,
      m: true,
    });
  }),
  turned(
    0,
    0.012,
    0,
    [
      [0.012, 0],
      [0.036, 0.012],
      [0.042, 0.04],
      [0.032, 0.07],
      [0.004, 0.091],
      [0.032, 0.112],
      [0.042, 0.142],
      [0.036, 0.17],
      [0.012, 0.182],
    ],
    '#dfeaf0',
    { ...GLASS, bevel: 0 },
  ),
  turned(
    0,
    0.014,
    0,
    [
      [0, 0],
      [0.03, 0.006],
      [0.036, 0.022],
      [0.02, 0.04],
      [0.003, 0.055],
    ],
    '#e0b86b',
    { ...MATT, bevel: 0 },
  ),
  turned(
    0,
    0.123,
    0,
    [
      [0.004, 0],
      [0.026, 0.014],
      [0.03, 0.035],
    ],
    '#e0b86b',
    { ...MATT, bevel: 0 },
  ),
];

function horse(): Part[] {
  const w = { ...WOOD, bevel: 0.003 };
  const c = '#9a6a42';
  const legs = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => b(sx * 0.055, 0.0675, sz * 0.015, 0.022, 0.07, 0.02, c, w)),
  );
  return [
    b(0.04, 0.007, 0, 0.28, 0.014, 0.08, '#6b4a32', { ...w, m: true }),
    b(0, 0.14, 0, 0.15, 0.07, 0.05, c, w),
    ...legs.map((p) => ({ ...p, p: [p.p[0], p.p[1] + 0.014, p.p[2]] as [number, number, number] })),
    b(0.088, 0.1735 + 0.014, 0, 0.04, 0.09, 0.04, c, { ...w, r: [0, 0, -0.55] }),
    b(0.146, 0.2105 + 0.014, 0, 0.032, 0.075, 0.032, c, { ...w, r: [0, 0, -2.0] }),
    ...[-1, 1].map((s) => b(0.116, 0.248 + 0.014, s * 0.01, 0.008, 0.022, 0.008, c, w)),
    b(0.063, 0.2 + 0.014, 0, 0.01, 0.07, 0.014, '#3a2a1c', { ...w, r: [0, 0, -0.55] }),
    b(-0.082, 0.14 + 0.014, 0, 0.014, 0.075, 0.016, '#3a2a1c', { ...w, r: [0, 0, 0.35] }),
  ];
}

const concrete = (c: string): Part[] => [
  cy(0, 0.025, 0, 0.11, 0.05, c, STONEY),
  b(0, 0.085, 0, 0.07, 0.07, 0.07, c, { ...STONEY, bevel: 0.002, r: [0, 0.78, 0] }),
  sp(0, 0.155, 0, 0.075, c, STONEY),
];

const pebbles = (): Part[] => {
  const spots: [number, number, number, number, string][] = [
    [-0.04, -0.02, 0.06, 0.04, '#8f8c86'],
    [0.03, -0.03, 0.055, 0.035, '#d6d1c6'],
    [0.0, 0.035, 0.07, 0.042, '#5f5d5a'],
    [-0.055, 0.03, 0.045, 0.03, '#b9b3a8'],
    [0.055, 0.025, 0.05, 0.034, '#7d7a75'],
    [0.01, -0.005, 0.05, 0.03, '#e8e4da'],
  ];
  return [
    turned(0, 0, 0, bowlProfile(0.11, 0.03), '#e9e2d3', { ...CERAMIC, bevel: 0 }),
    ...spots.map(([x, z, w, h, c], i) =>
      ell(x, 0.03 + h / 2 - 0.004 + (i === 5 ? 0.02 : 0), z, w, h, w * 0.8, c, {
        ...STONEY,
        rough: 0.45,
      }),
    ),
  ];
};

export const ITEMS_DECOR_ORNAMENTS: Record<string, Def> = {
  it_figurine_cat_white: cat(
    'Ceramic cat figurine, white 16 x 25',
    'ornament statue kitten sitting glossy',
    '#f1eee6',
    BLACK,
  ),
  it_figurine_cat_black: cat(
    'Ceramic cat figurine, matt black 16 x 25',
    'ornament statue kitten sitting',
    '#26282c',
    '#d9b34a',
  ),
  it_figurine_rabbit: rabbit(),
  it_sculpture_stacked_forms: item(
    'Decor',
    'Abstract sculpture, stacked forms 12 x 34',
    'ornament modern art object shelf',
    sculpture(),
  ),
  it_ornament_brass_bird: item(
    'Decor',
    'Brass bird on a wooden base 21 x 15',
    'ornament figurine metal gold sparrow',
    bird(),
  ),
  it_globe_desk_small: item(
    'Decor',
    'Desk globe, small 19 x 22',
    'world map geography ornament',
    globe(),
  ),
  it_hourglass_wood: item(
    'Decor',
    'Hourglass, wood and glass 10 x 20',
    'sand timer ornament',
    hourglass(),
  ),
  it_horse_wooden: item(
    'Decor',
    'Wooden horse, carved 29 x 28',
    'ornament figurine toy animal',
    horse(),
  ),
  it_concrete_geometric_grey: item(
    'Decor',
    'Concrete sculpture, geometric stack, grey',
    'ornament modern cement shapes',
    concrete('#9a9a96'),
  ),
  it_concrete_geometric_light: item(
    'Decor',
    'Concrete sculpture, geometric stack, light',
    'ornament modern cement shapes',
    concrete('#c4c0b6'),
  ),
  it_pebbles_on_dish: item(
    'Decor',
    'Pebbles on a ceramic dish 22 x 8',
    'stones zen centrepiece ornament',
    pebbles(),
  ),
};
