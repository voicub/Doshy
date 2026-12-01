import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import {
  b,
  BLACK,
  BRASS,
  BRASS_OPT,
  cy,
  item,
  MATT,
  sp,
  turned,
  WOOD,
  type Opt,
} from './catalog-items-decor-kit.utils';

// Table clocks: desk round, twin-bell alarm, digital bedside and a mantel clock. Faces look to +z; the hands read about ten past ten.

const disc = (
  x: number,
  y: number,
  z: number,
  dia: number,
  thick: number,
  c: string,
  o?: Opt,
): Part => cy(x, y, z, dia, thick, c, { ...o, r: [Math.PI / 2, 0, 0] });

/** A hand `len` long from the centre (x, y) at `ang` radians clockwise from twelve, in front of z. */
const hand = (
  x: number,
  y: number,
  z: number,
  len: number,
  ang: number,
  c: string,
  wid = 0.004,
): Part =>
  b(x + (len / 2) * Math.sin(ang), y + (len / 2) * Math.cos(ang), z, wid, len, 0.002, c, {
    bevel: 0,
    r: [0, 0, -ang],
    detail: 2,
  });

/** Dial: a white face of diameter `dia` with four ticks, hour and minute hands and a centre cap, drawn on the plane `z`. */
function dial(x: number, y: number, z: number, dia: number, ink: string): Part[] {
  const r = dia / 2;
  return [
    disc(x, y, z, dia, 0.002, '#f4f1ea', MATT),
    ...[0, 1, 2, 3].map((i) => {
      const a = (i * Math.PI) / 2;
      return b(
        x + r * 0.8 * Math.sin(a),
        y + r * 0.8 * Math.cos(a),
        z + 0.001,
        i % 2 ? 0.014 : 0.004,
        i % 2 ? 0.004 : 0.014,
        0.001,
        ink,
        { detail: 1 },
      );
    }),
    hand(x, y, z + 0.002, r * 0.55, 5.33, ink, 0.005),
    hand(x, y, z + 0.0035, r * 0.8, 1.05, ink),
    sp(x, y, z + 0.004, 0.008, ink, { detail: 2 }),
  ];
}

const deskRound = (): Part[] => [
  b(0, 0.0075, 0, 0.07, 0.015, 0.06, '#2b2c30', { ...BRASS_OPT, bevel: 0.003 }),
  disc(0, 0.075, 0, 0.12, 0.034, BRASS, BRASS_OPT),
  ...dial(0, 0.075, 0.017, 0.105, BLACK),
];

function twinBell(): Part[] {
  const bell = (s: number): Part =>
    turned(
      s * 0.034,
      0.113,
      0,
      [
        [0.026, 0],
        [0.028, 0.004],
        [0.022, 0.018],
        [0.01, 0.028],
        [0, 0.031],
      ],
      '#d9d6cf',
      { tex: 'metal', metal: 1, rough: 0.25, r: [0, 0, -s * 0.55] },
    );
  return [
    ...[-1, 1].map((s) =>
      b(s * 0.03, 0.01, 0, 0.012, 0.02, 0.012, '#d9d6cf', {
        tex: 'metal',
        metal: 1,
        rough: 0.25,
        bevel: 0.002,
        r: [0, 0, s * 0.25],
      }),
    ),
    disc(0, 0.0675, 0, 0.105, 0.042, '#c0392b', { tex: 'metal', metal: 0.6, rough: 0.3 }),
    disc(0, 0.0675, -0.001, 0.115, 0.012, '#d9d6cf', { tex: 'metal', metal: 1, rough: 0.2 }),
    ...dial(0, 0.0675, 0.021, 0.092, BLACK),
    bell(-1),
    bell(1),
    b(0, 0.128, 0, 0.008, 0.02, 0.008, '#d9d6cf', {
      tex: 'metal',
      metal: 1,
      rough: 0.25,
      detail: 2,
    }),
  ];
}

/** Seven-segment digit: segments a-g as thin glowing boxes; `x` is the digit's centre, `y` its centre height, `z` the front plane. */
const SEG: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '8': 'abcdefg',
};
const digit = (ch: string, x: number, y: number, z: number): Part[] => {
  const t = 0.004;
  const w = 0.016;
  const h = 0.014;
  const at: Record<string, [number, number, number, number]> = {
    a: [0, h, w, t],
    b: [w / 2, h / 2, t, h],
    c: [w / 2, -h / 2, t, h],
    d: [0, -h, w, t],
    e: [-w / 2, -h / 2, t, h],
    f: [-w / 2, h / 2, t, h],
    g: [0, 0, w, t],
  };
  return [...SEG[ch]].map((s) => {
    const [dx, dy, sx, sy] = at[s];
    return b(x + dx, y + dy, z, sx, sy, 0.001, '#ff3b30', { glow: true, bevel: 0, detail: 1 });
  });
};

const digital = (): Part[] => [
  b(0, 0.035, 0, 0.14, 0.07, 0.06, '#26282c', { tex: 'plastic', rough: 0.4, bevel: 0.006 }),
  b(0, 0.04, 0.0306, 0.12, 0.04, 0.001, '#1a0a0a', { glow: true, bevel: 0 }),
  ...['0', '8', '3', '0'].flatMap((ch, i) =>
    digit(ch, [-0.045, -0.02, 0.022, 0.047][i], 0.04, 0.0315),
  ),
  ...[-0.007, 0.007].map((dy) =>
    sp(0.0005, 0.04 + dy, 0.032, 0.004, '#ff3b30', { glow: true, detail: 1 }),
  ),
  ...[-0.04, -0.02, 0, 0.02, 0.04].map((x) =>
    b(x, 0.012, 0.0306, 0.008, 0.006, 0.001, '#4a4d52', { detail: 2 }),
  ),
];

const mantel = (): Part[] => {
  const wood = { ...WOOD, bevel: 0.004, m: true as const };
  return [
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) => cy(sx * 0.1, 0.005, sz * 0.04, 0.02, 0.01, BRASS, BRASS_OPT)),
    ),
    b(0, 0.0225, 0, 0.26, 0.025, 0.12, '#4a2f1e', wood),
    b(0, 0.105, 0, 0.22, 0.14, 0.1, '#4a2f1e', wood),
    disc(0, 0.175, 0, 0.22, 0.1, '#4a2f1e', wood),
    disc(0, 0.175, 0.05, 0.172, 0.004, BRASS, BRASS_OPT),
    ...dial(0, 0.175, 0.052, 0.15, BLACK),
    b(0, 0.075, 0.052, 0.1, 0.05, 0.002, '#2a1b10', { ...MATT, detail: 1 }),
    ...[-1, 1].map((s) =>
      cy(s * 0.11, 0.105, 0.0, 0.016, 0.14, BRASS, { ...BRASS_OPT, detail: 1 }),
    ),
  ];
};

export const ITEMS_DECOR_CLOCKS: Record<string, Def> = {
  it_clock_desk_round_brass: item(
    'Decor',
    'Desk clock, round brass 12 x 14',
    'table shelf analog standing',
    deskRound(),
  ),
  it_clock_alarm_twin_bell: item(
    'Decor',
    'Alarm clock, twin bell red 14 x 16',
    'bedside retro analogue wake up',
    twinBell(),
  ),
  it_clock_alarm_digital: item(
    'Decor',
    'Digital alarm clock, black 14 x 7',
    'bedside led display wake up',
    digital(),
  ),
  it_clock_mantel_walnut: item(
    'Decor',
    'Mantel clock, walnut arch 26 x 29',
    'shelf fireplace table analog wood',
    mantel(),
  ),
};
