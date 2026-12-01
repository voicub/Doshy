// Throws and blankets as separate items: folded stacks, loose folds, chunky knit, tartan, fleece, quilted, and a flat throw laid over a sofa seat.
import type { Def, Part } from './catalog.utils';
import { b, FAB } from './parts-kit.utils';
import { defs, mk, shade } from './catalog-items-soft-kit.utils';

const line = (
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  c: string,
): Part => b(x, y, z, sx, sy, sz, c, { ...FAB, detail: 1, bevel: 0 });

/** Fringe strands along the front (+z) edge of a slab of width w whose top is at y. */
const fringe = (w: number, y: number, z: number, c: string, n = 12): Part[] =>
  Array.from({ length: n }, (_, i) =>
    b(-w / 2 + (w * (i + 0.5)) / n, y, z + 0.012, 0.012, 0.01, 0.03, c, {
      ...FAB,
      detail: 1,
      bevel: 0,
    }),
  );

/** Folded stack: layers of decreasing size, each a thick slab with a soft edge. */
function stack(c: string, col: string, layers: string[], w = 0.45, d = 0.6): Def {
  const t = 0.045;
  return mk(
    `Throw blanket, ${col} wool folded stack`,
    'Living',
    [
      ...layers.map((lc, i) =>
        b(0, t / 2 + i * t, i % 2 ? 0.01 : -0.01, w - i * 0.02, t, d - i * 0.03, lc, {
          ...FAB,
          bevel: 0.015,
        }),
      ),
      ...fringe(w - 0.04, 0.008, d / 2 - 0.015, shade(c, 0.25)),
    ],
    'throw blanket plaid wool folded stack cosy sofa',
  );
}

/** Loosely folded throw: two offset, slightly twisted layers and a thick folded edge. */
function loose(c: string, col: string, name = 'Throw blanket'): Def {
  return mk(
    `${name}, ${col} loosely folded`,
    'Living',
    [
      b(0, 0.025, 0, 0.55, 0.05, 0.75, c, { ...FAB, bevel: 0.02, r: [0, 0.06, 0] }),
      b(0.02, 0.07, -0.02, 0.5, 0.04, 0.62, shade(c, 0.08), {
        ...FAB,
        bevel: 0.018,
        r: [0, -0.1, 0],
      }),
      b(-0.01, 0.105, -0.05, 0.46, 0.03, 0.45, shade(c, -0.06), {
        ...FAB,
        bevel: 0.014,
        r: [0, 0.14, 0],
      }),
      line(0.02, 0.092, 0.24, 0.44, 0.004, 0.012, shade(c, 0.3)),
    ],
    'throw blanket plaid cosy sofa wool soft',
  );
}

/** Chunky knit throw: thick folded slabs with a visible rope-like knit. */
function chunky(c: string, col: string): Def {
  const rib = Array.from({ length: 9 }, (_, i) =>
    line(0, 0.045 + i * 0.001, -0.33 + i * 0.082, 0.5, 0.012, 0.03, shade(c, i % 2 ? 0.14 : -0.1)),
  );
  return mk(
    `Throw blanket, ${col} chunky knit`,
    'Living',
    [
      b(0, 0.04, 0, 0.58, 0.08, 0.78, c, { ...FAB, bevel: 0.035 }),
      b(0, 0.105, 0.02, 0.52, 0.05, 0.62, shade(c, 0.06), { ...FAB, bevel: 0.025 }),
      ...rib.map((p) => ({ ...p, p: [p.p[0], 0.132, p.p[2] * 0.85] as [number, number, number] })),
    ],
    'throw blanket knit chunky wool merino cosy sofa',
  );
}

/** Tartan plaid folded: two colour bands crossing on the top fold plus a fringe. */
function tartan(c: string, col: string, band: string, thin: string): Def {
  const y = 0.114;
  return mk(
    `Tartan plaid, ${col} folded`,
    'Living',
    [
      b(0, 0.03, 0, 0.5, 0.06, 0.7, c, { ...FAB, bevel: 0.018 }),
      b(0, 0.09, 0.01, 0.46, 0.05, 0.62, c, { ...FAB, bevel: 0.016 }),
      ...[-0.15, 0, 0.15].flatMap((k) => [
        line(k, y, 0, 0.04, 0.004, 0.6, band),
        line(0, y, k * 2, 0.44, 0.004, 0.04, band),
        line(k + 0.045, y + 0.001, 0, 0.008, 0.004, 0.6, thin),
        line(0, y + 0.001, k * 2 + 0.045, 0.44, 0.004, 0.008, thin),
      ]),
      ...fringe(0.46, 0.008, 0.34, shade(c, 0.3)),
    ],
    'tartan plaid check blanket throw wool scottish folded',
  );
}

/** Fleece throw: smooth, two layers. */
function fleece(c: string, col: string): Def {
  return mk(
    `Fleece blanket, ${col} folded`,
    'Living',
    [
      b(0, 0.025, 0, 0.5, 0.05, 0.7, c, { ...FAB, rough: 1, bevel: 0.022 }),
      b(0, 0.075, 0.01, 0.46, 0.05, 0.62, shade(c, 0.05), { ...FAB, rough: 1, bevel: 0.022 }),
      line(0, 0.1, 0.3, 0.42, 0.004, 0.01, shade(c, -0.15)),
    ],
    'fleece blanket throw soft cosy polar folded',
  );
}

/** Quilted bedspread folded in three: a big stack with a stitched diamond grid. */
function quilted(c: string, col: string): Def {
  const g = shade(c, -0.14);
  return mk(
    `Quilted bedspread, ${col} folded`,
    'Bedroom',
    [
      b(0, 0.04, 0, 0.6, 0.08, 0.9, c, { ...FAB, bevel: 0.03 }),
      b(0, 0.115, 0, 0.58, 0.07, 0.88, shade(c, 0.05), { ...FAB, bevel: 0.03 }),
      ...Array.from({ length: 5 }, (_, i) => line(-0.2 + i * 0.1, 0.152, 0, 0.005, 0.004, 0.8, g)),
      ...Array.from({ length: 7 }, (_, i) =>
        line(0, 0.152, -0.36 + i * 0.12, 0.5, 0.004, 0.005, g),
      ),
      line(0, 0.15, 0.443, 0.56, 0.01, 0.006, shade(c, 0.3)),
    ],
    'bedspread quilt coverlet bed cover blanket folded patchwork',
  );
}

/** Throw laid flat over a sofa seat: a thin layer with fringed ends and a stripe. */
function flat(c: string, stripe: string, col: string): Def {
  return mk(
    `Throw blanket, ${col} laid flat 55 x 120`,
    'Living',
    [
      b(0, 0.012, 0, 1.2, 0.024, 0.55, c, { ...FAB, bevel: 0.01 }),
      line(0, 0.026, 0.12, 1.12, 0.004, 0.035, stripe),
      line(0, 0.026, -0.12, 1.12, 0.004, 0.035, stripe),
      ...[-1, 1].flatMap((s) =>
        Array.from({ length: 12 }, (_, i) =>
          b(s * 0.615, 0.01, -0.25 + (0.5 * i) / 11, 0.03, 0.008, 0.012, stripe, {
            ...FAB,
            detail: 1,
            bevel: 0,
          }),
        ),
      ),
    ],
    'throw blanket flat sofa seat cover plaid layer',
  );
}

export const ITEMS_SOFT_THROWS: Record<string, Def> = defs([
  ['throw_stack_oat', stack('#d8cdb8', 'oat', ['#d8cdb8', '#c1a77c', '#e9e2d3'])],
  ['throw_stack_blue', stack('#6f8aa3', 'blue grey', ['#51697f', '#8fa5b8', '#d9dfe4'])],
  [
    'throw_stack_terracotta',
    stack('#b8643e', 'terracotta', ['#b8643e', '#d99a6c', '#e9dcc4'], 0.5, 0.7),
  ],
  ['throw_loose_terracotta', loose('#b8643e', 'terracotta')],
  ['throw_loose_sage', loose('#9fae94', 'sage')],
  ['throw_loose_mustard', loose('#c9962c', 'mustard')],
  ['throw_chunky_cream', chunky('#ece4d2', 'cream')],
  ['throw_chunky_grey', chunky('#9a9da1', 'grey')],
  ['throw_chunky_blush', chunky('#e0b9b0', 'blush')],
  ['throw_tartan_red', tartan('#8e2a2a', 'red', '#1f2a2f', '#e6c35c')],
  ['throw_tartan_green', tartan('#2f5a45', 'green', '#1d2a44', '#d9d2b8')],
  ['throw_tartan_grey', tartan('#8d9096', 'grey', '#2b2d30', '#f1ece2')],
  ['throw_fleece_grey', fleece('#a9acb0', 'grey')],
  ['throw_fleece_cream', fleece('#efe7d6', 'cream')],
  ['throw_fleece_navy', fleece('#2f4260', 'navy')],
  ['bedspread_quilted_beige', quilted('#d8c9ac', 'beige')],
  ['bedspread_quilted_navy', quilted('#34496a', 'navy')],
  ['bedspread_quilted_sage', quilted('#a8b5a0', 'sage')],
  ['throw_flat_sand', flat('#d8c9ac', '#a8865a', 'sand')],
  ['throw_flat_grey', flat('#b4b7bb', '#6a6d72', 'grey')],
  ['throw_flat_rust', flat('#b8643e', '#e9dfc9', 'rust')],
]);
