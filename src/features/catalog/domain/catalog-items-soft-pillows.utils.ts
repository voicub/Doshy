// Scatter pillows for sofas and beds: one builder, many sizes, weaves and colours. Each result is a plain Def (colour is part of the design, no `m`).
import type { Def, Part } from './catalog.utils';
import { b, cy, sp, FAB, type Opt } from './parts-kit.utils';
import { defs, lean, mk, shade } from './catalog-items-soft-kit.utils';

type Style =
  'plain' | 'velvet' | 'knit' | 'cable' | 'stripe' | 'geo' | 'tuft' | 'fringe' | 'tassel' | 'fur';

export const LEAN = -0.25; // against a sofa back
export const LIE = -Math.PI / 2; // flat on a bed or floor: the editor only turns items about the vertical axis
const NAME: Record<Style, string> = {
  plain: 'linen',
  velvet: 'velvet',
  knit: 'chunky knit',
  cable: 'cable knit',
  stripe: 'striped',
  geo: 'geometric',
  tuft: 'tufted',
  fringe: 'fringed',
  tassel: 'tasselled',
  fur: 'faux fur',
};
const TAGS: Record<Style, string> = {
  plain: 'linen cotton plain',
  velvet: 'velvet plush',
  knit: 'knit chunky wool woven',
  cable: 'knit cable aran wool',
  stripe: 'striped stripes',
  geo: 'geometric pattern diamond',
  tuft: 'tufted buttons',
  fringe: 'fringe fringed boho',
  tassel: 'tassel tasselled corner boho',
  fur: 'fur faux fluffy shaggy',
};

/** Front-face decoration of a w x h pillow of thickness t, in the standing frame (front = +z). */
function face(w: number, h: number, t: number, st: Style, c: string, a: string): Part[] {
  const z = t / 2 + 0.002; // just proud of the front, which is flat away from the bevel
  const dtl: Opt = { ...FAB, detail: 1, bevel: 0 };
  const rows = (n: number, y0: number, y1: number) =>
    Array.from({ length: n }, (_, i) => y0 + ((y1 - y0) * i) / Math.max(1, n - 1));
  switch (st) {
    case 'velvet':
      return [-1, 1].flatMap((s) => [
        b(s * (w / 2 - 0.045), h / 2, z, 0.008, h - 0.1, 0.006, shade(c, -0.2), dtl),
        b(0, h / 2 + s * (h / 2 - 0.045), z, w - 0.1, 0.008, 0.006, shade(c, -0.2), dtl),
      ]);
    case 'knit':
      return rows(Math.round(h / 0.045), 0.07, h - 0.07).map((y, i) =>
        b(0, y, z + 0.004, w - 0.1, 0.022, 0.012, shade(c, i % 2 ? 0.18 : -0.12), dtl),
      );
    case 'cable':
      return [-0.24, 0, 0.24].flatMap((k) => [
        b(k * w, h / 2, z + 0.004, 0.055, h - 0.12, 0.014, shade(c, 0.2), { ...dtl, bevel: 0.006 }),
        ...rows(5, 0.12, h - 0.12).map((y) =>
          b(k * w, y, z + 0.012, 0.06, 0.012, 0.008, shade(c, -0.15), { ...dtl, r: [0, 0, 0.5] }),
        ),
      ]);
    case 'stripe':
      return rows(Math.round(h / 0.075), 0.07, h - 0.07)
        .filter((_, i) => i % 2)
        .map((y) => b(0, y, z, w - 0.1, 0.03, 0.006, a, dtl));
    case 'geo':
      return [
        b(0, h / 2, z, 0.22, 0.22, 0.006, a, { ...dtl, r: [0, 0, Math.PI / 4] }),
        b(0, h / 2, z + 0.003, 0.12, 0.12, 0.006, c, { ...dtl, r: [0, 0, Math.PI / 4] }),
        ...[
          [-0.32 * w, h / 2],
          [0.32 * w, h / 2],
          [0, h / 2 - 0.32 * h],
          [0, h / 2 + 0.32 * h],
        ].map(([x, y]) => b(x, y, z, 0.07, 0.07, 0.006, a, { ...dtl, r: [0, 0, Math.PI / 4] })),
      ];
    case 'tuft':
      return [
        ...[-1, 1].flatMap((s) => [
          b(s * w * 0.17, h / 2, z, 0.006, h - 0.12, 0.006, shade(c, -0.25), dtl),
          b(0, h / 2 + s * h * 0.17, z, w - 0.12, 0.006, 0.006, shade(c, -0.25), dtl),
        ]),
        ...[-1, 0, 1].flatMap((i) =>
          [-1, 0, 1].map((j) =>
            sp(i * w * 0.34, h / 2 + j * h * 0.34, z, 0.028, a, { ...FAB, detail: 2 }),
          ),
        ),
      ];
    case 'fringe':
      return [
        b(0, 0.07, z, w - 0.1, 0.012, 0.006, a, dtl),
        ...rows(Math.round((w - 0.1) / 0.03), -(w - 0.1) / 2 + 0.015, (w - 0.1) / 2 - 0.015).map(
          (x) => b(x, 0.04, z, 0.012, 0.06, 0.006, a, dtl),
        ),
      ];
    case 'tassel':
      return [-1, 1].flatMap((sx) =>
        [-1, 1].flatMap((sy) => [
          sp(sx * (w / 2 - 0.035), h / 2 + sy * (h / 2 - 0.035), z + 0.004, 0.04, a, {
            ...FAB,
            detail: 2,
          }),
          cy(sx * (w / 2 - 0.035), h / 2 + sy * (h / 2 - 0.035), z, 0.012, 0.05, a, {
            ...FAB,
            detail: 2,
            r: [Math.PI / 2, 0, 0],
          }),
        ]),
      );
    case 'fur':
      return rows(4, 0.1, h - 0.1).flatMap((y, i) =>
        rows(4 - (i % 2), -w / 2 + 0.1, w / 2 - 0.1).map((x) =>
          sp(x, y, z, 0.07, shade(c, 0.18), { ...FAB, rough: 1, detail: 2 }),
        ),
      );
    default:
      return [];
  }
}

/** A square or rectangular pillow standing and leaning back; `size` in metres (square) or [w, h]. */
export function squarePillow(
  size: number | [number, number],
  st: Style,
  c: string,
  col: string,
  a = '#f1ece2',
  tilt = LEAN,
): Def {
  const [w, h] = typeof size === 'number' ? [size, size] : size;
  const t =
    Math.min(0.16, 0.07 + Math.min(w, h) * 0.17) +
    (st === 'fur' || st === 'knit' || st === 'tuft' ? 0.02 : 0);
  const body = b(0, h / 2, 0, w, h, t, c, {
    ...FAB,
    bevel: t * 0.48,
    ...(st === 'velvet' ? { rough: 0.55 } : {}),
    ...(st === 'fur' ? { rough: 1 } : {}),
  });
  const kind =
    h === w
      ? `${Math.round(w * 100)} x ${Math.round(h * 100)}`
      : `${Math.round(h * 100)} x ${Math.round(w * 100)}`;
  const word = h === w ? (w >= 0.65 ? 'Euro pillow' : 'Scatter pillow') : 'Lumbar pillow';
  return mk(
    `${word}, ${col} ${NAME[st]} ${kind}`,
    'Living',
    lean([body, ...face(w, h, t, st, c, a)], tilt),
    `pillow cushion scatter throw sofa couch ${TAGS[st]}`,
  );
}

/** Round pillow: a disc leaning back. */
export function roundPillow(
  dia: number,
  st: 'velvet' | 'knit' | 'plain',
  c: string,
  col: string,
  tilt = LEAN,
): Def {
  const t = 0.1 + dia * 0.06;
  const disc = (d: number, y: number, col: string, o: Opt) =>
    cy(0, y, 0, d, t + (o.detail ? 0.006 : 0), col, { ...FAB, r: [Math.PI / 2, 0, 0], ...o });
  const parts: Part[] = [disc(dia, dia / 2, c, st === 'velvet' ? { rough: 0.55 } : {})];
  if (st === 'knit')
    parts.push(
      disc(dia * 0.78, dia / 2, shade(c, 0.18), { detail: 1 }),
      disc(dia * 0.52, dia / 2, shade(c, -0.1), { detail: 1 }),
      disc(dia * 0.26, dia / 2, shade(c, 0.18), { detail: 1 }),
    );
  else parts.push(sp(0, dia / 2, t / 2 + 0.004, 0.035, shade(c, -0.25), { ...FAB, detail: 2 }));
  return mk(
    `Round pillow, ${col} ${NAME[st]} ${Math.round(dia * 100)}`,
    'Living',
    lean(parts, tilt),
    `pillow cushion round circular scatter sofa ${TAGS[st]}`,
  );
}

/** Bolster: a cylinder lying along x, with pleated ends. */
export function bolster(
  dia: number,
  len: number,
  st: 'velvet' | 'plain',
  c: string,
  col: string,
): Def {
  const bar = (x: number, d: number, l: number, col: string, o: Opt) =>
    cy(x, dia / 2, 0, d, l, col, { ...FAB, r: [0, 0, Math.PI / 2], ...o });
  return mk(
    `Bolster pillow, ${col} ${NAME[st]} ${Math.round(dia * 100)} x ${Math.round(len * 100)}`,
    'Living',
    [
      bar(0, dia, len, c, st === 'velvet' ? { rough: 0.55 } : {}),
      ...[-1, 1].flatMap((s) => [
        bar(s * (len / 2 - 0.03), dia + 0.008, 0.012, shade(c, -0.25), { detail: 1 }),
        sp(s * (len / 2 + 0.002), dia / 2, 0, 0.035, shade(c, -0.25), { ...FAB, detail: 2 }),
      ]),
    ],
    `pillow bolster neck roll cushion sofa ${TAGS[st]}`,
  );
}

export const SQUARES: [number | [number, number], Style, string, string, string?][] = [
  [0.4, 'plain', '#d8cdb8', 'oat'],
  [0.45, 'plain', '#9fae94', 'sage'],
  [0.5, 'plain', '#c1784a', 'terracotta'],
  [0.6, 'plain', '#ece7dc', 'cream'],
  [0.65, 'plain', '#f4f1ea', 'white'],
  [0.65, 'velvet', '#2f5a45', 'forest green'],
  [0.45, 'velvet', '#2f6b57', 'emerald'],
  [0.45, 'velvet', '#d9a02c', 'mustard'],
  [0.5, 'velvet', '#24364f', 'navy'],
  [0.4, 'velvet', '#d9a3a0', 'dusty rose'],
  [0.6, 'velvet', '#3a3d42', 'charcoal'],
  [0.45, 'knit', '#ece4d2', 'cream'],
  [0.5, 'knit', '#9a9da1', 'grey'],
  [0.4, 'knit', '#a85a3a', 'rust'],
  [0.45, 'cable', '#f2ede1', 'ivory'],
  [0.5, 'cable', '#cdbf9f', 'oatmeal'],
  [0.45, 'stripe', '#24364f', 'navy and cream', '#efe9dc'],
  [0.5, 'stripe', '#c1784a', 'terracotta and cream', '#efe9dc'],
  [0.4, 'stripe', '#2b2d30', 'black and white', '#f4f1ea'],
  [0.45, 'geo', '#d9a02c', 'mustard and charcoal', '#3a3d42'],
  [0.5, 'geo', '#2f7f84', 'teal and cream', '#efe9dc'],
  [0.6, 'geo', '#e3b6ad', 'blush and burgundy', '#7a2f3a'],
  [0.45, 'tuft', '#8d9096', 'grey'],
  [0.5, 'tuft', '#6f7a48', 'olive'],
  [0.4, 'tuft', '#e6dfd0', 'cream'],
  [0.45, 'fringe', '#c9962c', 'ochre', '#e8d9a8'],
  [0.5, 'fringe', '#e9e2d3', 'cream', '#cdbf9f'],
  [0.45, 'tassel', '#2f7f84', 'teal', '#e8d9a8'],
  [0.5, 'tassel', '#e3b6ad', 'blush', '#c9962c'],
  [0.45, 'fur', '#f0ebe1', 'ivory'],
  [0.5, 'fur', '#9a9da1', 'grey'],
  [0.4, 'fur', '#5a3b2a', 'chocolate'],
  [[0.5, 0.3], 'plain', '#d8cdb8', 'oat'],
  [[0.5, 0.3], 'velvet', '#a85a3a', 'rust'],
  [[0.5, 0.3], 'knit', '#ece4d2', 'cream'],
  [[0.5, 0.3], 'stripe', '#2f5a45', 'green and cream', '#efe9dc'],
  [[0.5, 0.3], 'geo', '#2f7f84', 'teal and cream', '#efe9dc'],
];

export const squareId = (size: number | [number, number], st: Style, col: string): string => {
  const [w, h] = typeof size === 'number' ? [size, size] : size;
  return `pillow_${st}_${col.replace(/ and /g, '_').replace(/ /g, '_')}_${Math.round(w * 100)}${h === w ? '' : `x${Math.round(h * 100)}`}`;
};
const SQUARE_DEFS: [string, Def][] = SQUARES.map(([size, st, c, col, a]) => [
  squareId(size, st, col),
  squarePillow(size, st, c, col, a),
]);

const ROUND_DEFS: [string, Def][] = [
  ['pillow_round_velvet_40', roundPillow(0.4, 'velvet', '#d9a02c', 'mustard')],
  ['pillow_round_knit_45', roundPillow(0.45, 'knit', '#ece4d2', 'cream')],
  ['pillow_round_linen_35', roundPillow(0.35, 'plain', '#9fae94', 'sage')],
  ['pillow_bolster_velvet', bolster(0.18, 0.55, 'velvet', '#7a2f3a', 'burgundy')],
  ['pillow_bolster_linen', bolster(0.2, 0.6, 'plain', '#d8cdb8', 'oat')],
];

export const ITEMS_SOFT_PILLOWS: Record<string, Def> = defs([...SQUARE_DEFS, ...ROUND_DEFS]);
