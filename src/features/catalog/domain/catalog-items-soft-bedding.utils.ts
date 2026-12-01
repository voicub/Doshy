// Bedding as separate items: bed pillows, seat pads, duvets, fitted and top sheets, bed runners. Layers sit at y = 0; the editor raises them onto the mattress.
import type { Def, Part } from './catalog.utils';
import { b, cy, sp, FAB } from './parts-kit.utils';
import { defs, mk, shade } from './catalog-items-soft-kit.utils';

const cm = (n: number) => Math.round(n * 100);
const line = (
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  c: string,
): Part => b(x, y, z, sx, sy, sz, c, { ...FAB, detail: 1, bevel: 0 });

/** Bed pillow lying flat: a crowned body with a sewn flange border (oxford edge). */
function bedPillow(
  w: number,
  d: number,
  c: string,
  col: string,
  t = 0.13,
  name = 'Bed pillow',
): Def {
  const flange = shade(c, -0.1);
  return mk(
    `${name}, ${col} ${cm(w)} x ${cm(d)}`,
    'Bedroom',
    [
      b(0, t * 0.4, 0, w, t * 0.8, d, c, { ...FAB, bevel: t * 0.36 }),
      b(0, t * 0.8, 0, w * 0.82, t * 0.4, d * 0.86, c, { ...FAB, bevel: t * 0.18 }),
      line(0, t * 0.82, d / 2 - 0.045, w - 0.08, 0.006, 0.006, flange),
      line(0, t * 0.82, -d / 2 + 0.045, w - 0.08, 0.006, 0.006, flange),
      line(w / 2 - 0.045, t * 0.82, 0, 0.006, 0.006, d - 0.08, flange),
      line(-w / 2 + 0.045, t * 0.82, 0, 0.006, 0.006, d - 0.08, flange),
    ],
    'pillow bed sleeping head cushion bedding',
  );
}

/** Chair or bench pad: a thin cushion with back ties; `tufted` adds buttons. */
function seatPad(w: number, d: number, c: string, col: string, name: string, tufted = false): Def {
  const dark = shade(c, -0.25);
  return mk(
    `${name}, ${col} ${cm(w)} x ${cm(d)}`,
    'Living',
    [
      b(0, 0.03, 0, w, 0.06, d, c, { ...FAB, bevel: 0.022 }),
      line(0, 0.062, d / 2 - 0.02, w - 0.06, 0.004, 0.004, dark),
      ...[-1, 1].flatMap((s) => [
        b(s * (w / 2 - 0.05), 0.03, -d / 2 + 0.035, 0.02, 0.008, 0.07, dark, {
          ...FAB,
          detail: 2,
          bevel: 0,
        }),
      ]),
      ...(tufted
        ? [-1, 0, 1].flatMap((i) =>
            [-1, 1].map((j) =>
              sp(i * w * 0.27, 0.063, j * d * 0.22, 0.026, dark, { ...FAB, detail: 2 }),
            ),
          )
        : []),
    ],
    'seat pad chair cushion bench dining seat cushion tie',
  );
}

/** Duvet or comforter as a bed layer: thick quilted slab with the top edge folded back over the head end (-z). */
function duvet(w: number, d: number, c: string, col: string, lining = '#eee9df'): Def {
  const t = w < 1 ? 0.09 : 0.12;
  const fold = 0.38;
  const seam = shade(c, -0.12);
  const across = Math.max(2, Math.round(d / 0.45));
  const along = Math.max(1, Math.round(w / 0.4));
  return mk(
    `Duvet, ${col} ${cm(w)} x ${cm(d)}`,
    'Bedroom',
    [
      b(0, t / 2, 0, w, t, d, c, { ...FAB, bevel: 0.04 }),
      // folded-back head edge: the lining shows, rolled at the fold
      b(0, t + 0.012, -d / 2 + fold / 2 + 0.02, w * 0.98, 0.026, fold, lining, {
        ...FAB,
        bevel: 0.01,
      }),
      cy(0, t + 0.026, -d / 2 + fold + 0.02, 0.05, w * 0.98, lining, {
        ...FAB,
        r: [0, 0, Math.PI / 2],
      }),
      ...Array.from({ length: across - 1 }, (_, i) =>
        line(
          0,
          t + 0.002,
          -d / 2 + fold + 0.1 + ((d - fold - 0.2) * (i + 0.5)) / (across - 1),
          w - 0.12,
          0.004,
          0.006,
          seam,
        ),
      ),
      ...Array.from({ length: along - 1 }, (_, i) =>
        line(
          -w / 2 + (w * (i + 1)) / along,
          t + 0.002,
          fold / 2,
          0.006,
          0.004,
          d - fold - 0.12,
          seam,
        ),
      ),
    ],
    'duvet comforter quilt blanket bed cover bedding',
  );
}

/** Fitted sheet layer: a thin slab with elastic corners. */
function fittedSheet(w: number, d: number, c: string, col: string): Def {
  return mk(
    `Fitted sheet, ${col} ${cm(w)} x ${cm(d)}`,
    'Bedroom',
    [
      b(0, 0.01, 0, w, 0.02, d, c, { ...FAB, bevel: 0.008 }),
      ...[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) =>
          b(sx * (w / 2 - 0.05), 0.022, sz * (d / 2 - 0.05), 0.12, 0.006, 0.12, shade(c, -0.1), {
            ...FAB,
            detail: 1,
            bevel: 0,
            r: [0, sx * sz * 0.785, 0],
          }),
        ),
      ),
    ],
    'sheet fitted bottom sheet bed linen bedding',
  );
}

/** Top sheet with the head hem turned back over a contrasting band. */
function topSheet(w: number, d: number, c: string, col: string): Def {
  return mk(
    `Top sheet, ${col} ${cm(w)} x ${cm(d)}`,
    'Bedroom',
    [
      b(0, 0.0125, 0, w, 0.025, d, c, { ...FAB, bevel: 0.01 }),
      b(0, 0.03, -d / 2 + 0.22, w * 0.99, 0.012, 0.4, shade(c, 0.2), { ...FAB, bevel: 0.005 }),
      line(0, 0.027, 0.1, w - 0.1, 0.004, 0.006, shade(c, -0.1)),
    ],
    'sheet flat top sheet bed linen bedding',
  );
}

/** Bed runner lying across the foot of the bed (width along x). */
function runner(w: number, c: string, col: string, band: string, fringe: boolean): Def {
  const d = 0.45;
  return mk(
    `Bed runner, ${col} ${cm(w)} x ${cm(d)}`,
    'Bedroom',
    [
      b(0, 0.0175, 0, w, 0.035, d, c, { ...FAB, bevel: 0.012 }),
      line(0, 0.037, d / 2 - 0.05, w - 0.04, 0.004, 0.025, band),
      line(0, 0.037, -d / 2 + 0.05, w - 0.04, 0.004, 0.025, band),
      ...(fringe
        ? [-1, 1].flatMap((s) =>
            Array.from({ length: 12 }, (_, i) =>
              b(
                s * (w / 2 - 0.03),
                0.012,
                -d / 2 + 0.05 + ((d - 0.1) * i) / 11,
                0.05,
                0.01,
                0.014,
                band,
                {
                  ...FAB,
                  detail: 1,
                  bevel: 0,
                },
              ),
            ),
          )
        : []),
    ],
    'bed runner scarf foot of bed throw bedding',
  );
}

const SIZES: [number, number][] = [
  [0.9, 2],
  [1.4, 2],
  [1.6, 2.1],
  [1.8, 2.2],
  [2, 2.2],
];
const SHEET_COLS: [string, string][] = [
  ['white', '#f2efe8'],
  ['grey', '#a9acb0'],
  ['sage', '#a8b5a0'],
  ['blue', '#9db2c4'],
  ['blush', '#e3c4bd'],
];

export const ITEMS_SOFT_BEDDING: Record<string, Def> = defs([
  ['pillow_bed_50x70_white', bedPillow(0.5, 0.7, '#f2efe8', 'white')],
  ['pillow_bed_50x70_grey', bedPillow(0.5, 0.7, '#b4b7bb', 'grey')],
  ['pillow_bed_40x80_white', bedPillow(0.4, 0.8, '#f2efe8', 'white')],
  ['pillow_bed_40x80_blue', bedPillow(0.4, 0.8, '#aebfcd', 'blue')],
  ['pillow_bed_65x65_white', bedPillow(0.65, 0.65, '#f2efe8', 'white', 0.15, 'Euro bed pillow')],
  ['pillow_body_40x140_white', bedPillow(0.4, 1.4, '#f2efe8', 'white', 0.2, 'Body pillow')],
  ['pillow_body_40x140_grey', bedPillow(0.4, 1.4, '#a9acb0', 'grey', 0.2, 'Body pillow')],
  ['seat_pad_40_grey', seatPad(0.4, 0.4, '#9a9da1', 'grey', 'Seat pad')],
  ['seat_pad_40_ochre', seatPad(0.4, 0.4, '#c9962c', 'ochre', 'Seat pad')],
  ['seat_pad_45_tufted_navy', seatPad(0.45, 0.45, '#24364f', 'navy', 'Tufted seat pad', true)],
  ['seat_pad_bench_100_sage', seatPad(1, 0.35, '#9fae94', 'sage', 'Bench pad', true)],
  ...SIZES.map(([w, d]): [string, Def] => [
    `duvet_${cm(w)}_white`,
    duvet(w, d, '#f4f1ea', 'white'),
  ]),
  ['duvet_160_grey', duvet(1.6, 2.1, '#a9acb0', 'grey', '#d9dadc')],
  ['duvet_180_navy', duvet(1.8, 2.2, '#2f4260', 'navy', '#c9d0da')],
  ['duvet_200_taupe', duvet(2, 2.2, '#b5a592', 'taupe', '#ece6da')],
  ...SIZES.slice(1).map(([w, d], i): [string, Def] => {
    const [col, c] = SHEET_COLS[i];
    return [`sheet_fitted_${cm(w)}_${col}`, fittedSheet(w, d, c, col)];
  }),
  ['sheet_fitted_90_white', fittedSheet(0.9, 2, '#f2efe8', 'white')],
  ['sheet_top_180_white', topSheet(1.8, 2.4, '#f2efe8', 'white')],
  ['sheet_top_160_blue', topSheet(1.6, 2.2, '#9db2c4', 'blue')],
  ['runner_bed_180_cream', runner(1.8, '#e4dccb', 'cream', '#c9962c', true)],
  ['runner_bed_180_grey', runner(1.8, '#8d9096', 'grey', '#e9e5da', false)],
  ['runner_bed_200_terracotta', runner(2, '#b8643e', 'terracotta', '#e9dfc9', true)],
]);
