import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import {
  b,
  BLACK,
  BRASS,
  BRASS_OPT,
  cy,
  dishProfile,
  flame,
  FLAME,
  GLASS,
  item,
  MATT,
  sp,
  turned,
  WAX,
  type Opt,
} from './catalog-items-decor-kit.utils';

// Candles and their holders. Flames are glow parts and each piece carries a faint warm light, like the existing candle sets.

const warm = (y: number, k = 0.2): Partial<Def> => ({ light: { y, color: FLAME, k } });

/** A pillar candle of radius `r` and height `h` standing on `y`, with its flame. */
const pillar = (x: number, y: number, z: number, r: number, h: number, c: string): Part[] => [
  turned(
    x,
    y,
    z,
    [
      [r, 0],
      [r - 0.002, h * 0.9],
      [r - 0.005, h],
    ],
    c,
    { ...WAX, bevel: 0 },
  ),
  ...flame(x, y + h, z),
];

const taper = (x: number, y: number, z: number, h: number, c: string): Part[] => [
  cy(x, y + h / 2, z, 0.02, h, c, { ...WAX, bevel: 0 }),
  ...flame(x, y + h, z),
];

const pillarItem = (label: string, tags: string, r: number, h: number, c: string): Def =>
  item('Decor', label, tags, pillar(0, 0, 0, r, h, c), warm(h + 0.02));

const taperPair = (label: string, c: string, o: Opt): Def => {
  const holder = (x: number): Part[] => [
    turned(
      x,
      0,
      0,
      [
        [0.045, 0],
        [0.045, 0.008],
        [0.016, 0.02],
        [0.01, 0.1],
        [0.022, 0.115],
        [0.02, 0.13],
      ],
      c,
      o,
    ),
    ...taper(x, 0.12, 0, 0.26, '#efe9dc'),
  ];
  return item(
    'Decor',
    label,
    'candlestick taper dinner table holder pair',
    [...holder(-0.07), ...holder(0.07)],
    warm(0.42, 0.3),
  );
};

const hurricane = (label: string, r: number, h: number, candle: number): Def => {
  const base = 0.012;
  return item(
    'Decor',
    label,
    'glass lantern windlight storm lamp candle holder',
    [
      turned(0, 0, 0, dishProfile(r, h, 0.004, base), '#dfeaf0', { ...GLASS, bevel: 0 }),
      ...pillar(0, base, 0, r * 0.6, candle, '#f1eee6'),
    ],
    warm(base + candle + 0.02),
  );
};

const mirrorTealights = (): Part[] => {
  const spots: [number, number][] = [
    [0, 0],
    [0.065, 0.02],
    [-0.06, 0.035],
    [0.02, -0.065],
    [-0.035, -0.055],
  ];
  return [
    cy(0, 0.005, 0, 0.26, 0.01, '#c8d3d8', { metal: 1, rough: 0.04, bevel: 0.001 }),
    cy(0, 0.0105, 0, 0.268, 0.003, BRASS, { ...BRASS_OPT, detail: 1 }),
    ...spots.flatMap(([x, z]) => [
      cy(x, 0.0235, z, 0.04, 0.026, '#c9ced1', {
        tex: 'metal',
        metal: 1,
        rough: 0.3,
        bevel: 0.001,
      }),
      sp(x, 0.046, z, 0.02, FLAME, { glow: true, twinkle: 2 }),
    ]),
  ];
};

const lantern = (label: string, tags: string, c: string, o: Opt): Def => {
  const posts = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => b(sx * 0.068, 0.15, sz * 0.068, 0.012, 0.26, 0.012, c, o)),
  );
  return item(
    'Decor',
    label,
    tags,
    [
      b(0, 0.01, 0, 0.16, 0.02, 0.16, c, o),
      ...posts,
      b(0, 0.274, 0, 0.17, 0.016, 0.17, c, o),
      turned(
        0,
        0.282,
        0,
        [
          [0.085, 0],
          [0.03, 0.04],
          [0.012, 0.055],
        ],
        c,
        o,
      ),
      ...[-1, 1].flatMap((s) => [
        b(s * 0.068, 0.15, 0, 0.004, 0.25, 0.124, '#dfeaf0', { ...GLASS, bevel: 0 }),
        b(0, 0.15, s * 0.068, 0.124, 0.25, 0.004, '#dfeaf0', { ...GLASS, bevel: 0 }),
      ]),
      b(0, 0.35, 0, 0.12, 0.008, 0.008, c, { ...o, detail: 2 }),
      ...pillar(0, 0.02, 0, 0.03, 0.1, '#efe9dc'),
    ],
    warm(0.15, 0.3),
  );
};

const jar = (label: string, wax: string, glass: string): Def =>
  item('Decor', label, 'scented soy candle container jar', [
    turned(0, 0, 0, dishProfile(0.04, 0.09, 0.004, 0.006), glass, { ...GLASS, bevel: 0 }),
    cy(0, 0.0375, 0, 0.074, 0.075, wax, { ...WAX, bevel: 0 }),
    cy(0, 0.052, 0, 0.003, 0.012, BLACK, { detail: 2 }),
    cy(0, 0.095, 0, 0.086, 0.012, '#2b2c30', { tex: 'metal', metal: 0.9, rough: 0.4 }),
  ]);

const votives = (): Part[] =>
  [-0.07, 0, 0.07].flatMap((x, i) => {
    const h = [0.07, 0.085, 0.07][i];
    return [
      turned(
        x,
        0,
        i === 1 ? -0.015 : 0.01,
        dishProfile(0.032, h, 0.003, 0.006),
        ['#e0a0a0', '#e8d9b8', '#a8c4b0'][i],
        { ...GLASS, bevel: 0 },
      ),
      cy(x, 0.02, i === 1 ? -0.015 : 0.01, 0.045, 0.026, '#f1eee6', { ...WAX, bevel: 0 }),
      sp(x, 0.044, i === 1 ? -0.015 : 0.01, 0.018, FLAME, { glow: true, twinkle: 2 }),
    ];
  });

const candelabra = (): Part[] => [
  turned(
    0,
    0,
    0,
    [
      [0.06, 0],
      [0.06, 0.01],
      [0.02, 0.03],
      [0.012, 0.1],
      [0.02, 0.12],
      [0.012, 0.15],
    ],
    BRASS,
    BRASS_OPT,
  ),
  cy(0, 0.16, 0, 0.012, 0.24, BRASS, { ...BRASS_OPT, r: [0, 0, Math.PI / 2] }),
  ...[-0.12, 0, 0.12].flatMap((x) => [
    turned(
      x,
      0.16,
      0,
      [
        [0.02, 0],
        [0.022, 0.012],
        [0.017, 0.02],
      ],
      BRASS,
      BRASS_OPT,
    ),
    ...taper(x, 0.18, 0, 0.22, '#efe9dc'),
  ]),
];

export const ITEMS_DECOR_CANDLES: Record<string, Def> = {
  it_candle_pillar_white_7x12: pillarItem(
    'Pillar candle, white 7 x 16',
    'wax table lit',
    0.035,
    0.12,
    '#f1eee6',
  ),
  it_candle_pillar_ivory_8x20: pillarItem(
    'Pillar candle, ivory 8 x 24',
    'wax table lit tall',
    0.04,
    0.2,
    '#e8dcc0',
  ),
  it_candle_pillar_sage_6x25: pillarItem(
    'Pillar candle, sage 6 x 29',
    'wax table lit tall green',
    0.03,
    0.25,
    '#a8b8a0',
  ),
  it_candle_taper_pair_brass: taperPair('Taper candles in brass holders, pair', BRASS, BRASS_OPT),
  it_candle_taper_pair_black: taperPair('Taper candles in black holders, pair', '#26282c', {
    tex: 'metal',
    metal: 0.85,
    rough: 0.45,
  }),
  it_candle_hurricane_small: hurricane(
    'Hurricane lamp, glass 12 x 18 with candle',
    0.06,
    0.18,
    0.1,
  ),
  it_candle_hurricane_large: hurricane(
    'Hurricane lamp, glass 16 x 30 with candle',
    0.08,
    0.3,
    0.18,
  ),
  it_candle_tealights_mirror: item(
    'Decor',
    'Tealights on a round mirror tray 26',
    'tea light centrepiece set candles',
    mirrorTealights(),
    warm(0.06, 0.25),
  ),
  it_candle_lantern_black: lantern(
    'Lantern, small black metal 17 x 34',
    'garden table candle holder',
    '#232427',
    { tex: 'metal', metal: 0.85, rough: 0.45 },
  ),
  it_candle_lantern_white: lantern(
    'Lantern, small white wood 17 x 34',
    'garden table candle holder scandinavian',
    '#ece9e1',
    { ...MATT },
  ),
  it_candle_jar_sand: jar('Scented candle in a glass jar, sand', '#e4d3b0', '#dfeaf0'),
  it_candle_jar_terracotta: jar('Scented candle in an amber glass jar', '#d9a77e', '#b8722e'),
  it_candle_votives_trio: item(
    'Decor',
    'Glass votives, set of three with tealights',
    'votive candle holder coloured glass',
    votives(),
    warm(0.06, 0.25),
  ),
  it_candelabra_brass_3: item(
    'Decor',
    'Candelabra, brass, three arms 29 x 44',
    'candle holder tapers dinner',
    candelabra(),
    warm(0.42, 0.35),
  ),
};
