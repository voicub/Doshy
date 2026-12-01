import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import { b, BRASS, BRASS_OPT, item, MATT, PAPER, WOOD } from './catalog-items-decor-kit.utils';

// Standing picture frames: a frame box, a white mat, the print and a rear easel leg. Sizes are the common photo formats in centimetres (width x height).

type Print = 'landscape' | 'abstract' | 'photo' | 'botanical';
type Finish = { c: string; metal?: true };
const OAK: Finish = { c: '#c9a46b' };
const WALNUT: Finish = { c: '#6b4a32' };
const BLACK_F: Finish = { c: '#232427' };
const WHITE_F: Finish = { c: '#ece9e1' };
const GOLD_F: Finish = { c: BRASS, metal: true };

const DEPTH = 0.018;
const LEAN = 0.12; // radians the frame leans back on its leg
const FRAME_BORDER = 0.016;
const MAT_BORDER = 0.022;

/** The print, drawn as flat colour fields on the mat; (aw, ah) is the visible print size, z its plane. Detail parts: the frame and mat carry the silhouette. */
function art(kind: Print, aw: number, ah: number, y: number, z: number): Part[] {
  const f = (x: number, yy: number, w: number, h: number, c: string): Part =>
    b(x * aw, y + yy * ah, z, w * aw, h * ah, 0.001, c, { ...MATT, bevel: 0, detail: 1 });
  if (kind === 'landscape')
    return [
      f(0, 0, 1, 1, '#9cc7e0'),
      f(0, -0.26, 1, 0.48, '#6f9d58'),
      f(-0.2, -0.1, 0.7, 0.22, '#4d7d3d'),
      f(0.25, 0.28, 0.16 * (ah / aw), 0.16, '#f2d56b'),
    ];
  if (kind === 'abstract')
    return [
      f(0, 0, 1, 1, '#efe5d3'),
      f(-0.18, -0.12, 0.42, 0.62, '#c9714b'),
      f(0.2, -0.2, 0.3, 0.46, '#2f4a5c'),
      f(0.05, 0.3, 0.5, 0.14, '#d9a02c'),
    ];
  if (kind === 'photo')
    return [
      f(0, 0, 1, 1, '#b8c6c9'),
      f(0, -0.3, 1, 0.4, '#7e8f7a'),
      f(-0.12, -0.08, 0.18, 0.5, '#3a3a42'),
      f(0.12, -0.14, 0.18, 0.38, '#7a3b2e'),
      f(-0.12, 0.24, 0.12 * (ah / aw), 0.12, '#e6c9a8'),
    ];
  return [
    f(0, 0, 1, 1, '#f4f1ea'),
    f(0, -0.1, 0.03, 0.7, '#4f6b4a'),
    f(-0.14, 0.05, 0.22, 0.12, '#6f9d58'),
    f(0.14, -0.05, 0.22, 0.12, '#6f9d58'),
    f(-0.12, -0.22, 0.2, 0.1, '#6f9d58'),
  ];
}

/** Leans every part back by `a` about the bottom front edge: positions turn with it, the lowest corner is lifted back onto y = 0. */
const lean = (parts: Part[], a: number): Part[] =>
  parts.map((p) => ({
    ...p,
    p: [
      p.p[0],
      p.p[1] * Math.cos(a) + p.p[2] * Math.sin(a) + (DEPTH / 2) * Math.sin(a),
      -p.p[1] * Math.sin(a) + p.p[2] * Math.cos(a),
    ],
    r: [-a, 0, 0],
  }));

function frame(label: string, tags: string, w: number, h: number, fin: Finish, print: Print): Def {
  const aw = w - 2 * (FRAME_BORDER + MAT_BORDER);
  const ah = h - 2 * (FRAME_BORDER + MAT_BORDER);
  const wood = fin.metal ? { ...BRASS_OPT, bevel: 0.002 } : { ...WOOD, bevel: 0.003 };
  const rail = (x: number, y: number, sx: number, sy: number): Part =>
    b(x, y, 0, sx, sy, DEPTH, fin.c, { ...wood, ...(fin.metal ? {} : { m: true as const }) });
  const front = [
    rail(0, FRAME_BORDER / 2, w, FRAME_BORDER),
    rail(0, h - FRAME_BORDER / 2, w, FRAME_BORDER),
    rail(-w / 2 + FRAME_BORDER / 2, h / 2, FRAME_BORDER, h - 2 * FRAME_BORDER),
    rail(w / 2 - FRAME_BORDER / 2, h / 2, FRAME_BORDER, h - 2 * FRAME_BORDER),
    b(0, h / 2, -DEPTH / 2 + 0.002, w - 2 * FRAME_BORDER, h - 2 * FRAME_BORDER, 0.004, '#2a2b2e', {
      ...MATT,
      bevel: 0,
    }),
    b(0, h / 2, 0, w - 2 * FRAME_BORDER, h - 2 * FRAME_BORDER, 0.006, PAPER, { ...MATT, bevel: 0 }),
    ...art(print, aw, ah, h / 2, 0.0035),
  ];
  // rear leg: from 60% up the back of the leaning frame down to the floor 22% of the height behind it
  const top = [0.6 * h * Math.cos(LEAN), -0.6 * h * Math.sin(LEAN) - (DEPTH / 2) * Math.cos(LEAN)];
  const run = 0.22 * h;
  const len = Math.hypot(top[0], run);
  const leg = b(0, top[0] / 2, top[1] - run / 2, 0.03, len, 0.006, '#4a3a2c', {
    ...WOOD,
    bevel: 0.001,
    r: [Math.atan2(run, top[0]), 0, 0],
  });
  return item('Decor', label, tags, [...lean(front, LEAN), leg]);
}

export const ITEMS_DECOR_FRAMES: Record<string, Def> = {
  it_frame_13x18_oak: frame(
    'Picture frame, oak 13 x 18',
    'photo frame portrait standing small',
    0.13,
    0.18,
    OAK,
    'photo',
  ),
  it_frame_13x18_brass: frame(
    'Picture frame, brass 13 x 18',
    'photo frame gold metal standing small',
    0.13,
    0.18,
    GOLD_F,
    'botanical',
  ),
  it_frame_18x13_walnut: frame(
    'Picture frame, walnut 18 x 13 landscape',
    'photo frame horizontal standing small',
    0.18,
    0.13,
    WALNUT,
    'landscape',
  ),
  it_frame_20x25_black: frame(
    'Picture frame, black 20 x 25',
    'photo frame print modern standing',
    0.2,
    0.25,
    BLACK_F,
    'abstract',
  ),
  it_frame_20x25_white: frame(
    'Picture frame, white 20 x 25',
    'photo frame print scandinavian standing',
    0.2,
    0.25,
    WHITE_F,
    'botanical',
  ),
  it_frame_30x40_oak: frame(
    'Picture frame, oak 30 x 40',
    'photo frame print large standing poster',
    0.3,
    0.4,
    OAK,
    'landscape',
  ),
  it_frame_30x40_black: frame(
    'Picture frame, black 30 x 40',
    'photo frame print large standing poster',
    0.3,
    0.4,
    BLACK_F,
    'abstract',
  ),
  it_frame_40x30_walnut: frame(
    'Picture frame, walnut 40 x 30 landscape',
    'photo frame horizontal large standing',
    0.4,
    0.3,
    WALNUT,
    'photo',
  ),
};
