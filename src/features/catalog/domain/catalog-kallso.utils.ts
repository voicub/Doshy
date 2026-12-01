import type { Def, Part } from './catalog.utils';
import { b, BLACK_METAL, cushion, cy, LEATHER, RUBBER, sp, STEEL, WOOD } from './parts-kit.utils';

const PI2 = Math.PI / 2;

// ---- IKEA KALLSÖ (solid pine, grey stain; the hall bench with shoe storage and the hat rack) ----
// One builder per real piece, so the exact kinds and the multi-unit hall pieces share every part. Measures from the IKEA drawings.
// The bench, its shoe shelves, the hat rack, the drawer unit, the seat pads and the shoes are separate pieces in the catalog (the composites of the hall are legacy
// and split into them: catalog-splits-kallso.utils.ts), so the builders below stay the single source of every board.
const K_PINE = '#cba86d';
const K_PINE_SLAT = '#c0a068';
const K_GREY = '#8c8e8f';
const K_BLACK = '#26282b';
export const K_PAD = '#7aa070';
const kPine = { ...WOOD, m: true as const };
const kStain = { ...WOOD, rough: 0.7 }; // grey stain leaves the grain visible

/** One slatted shoe shelf, `w` wide, centred at x; `t` = top of the shelf. The front and back boards stand proud of the slats, which run along the length. */
const kallsoShelf = (x: number, w: number, t: number): Part[] => [
  ...[-1, 1].map((s) =>
    b(x, t - 0.02, s * 0.14, w - 0.04, 0.04, 0.02, K_PINE, { ...kPine, bevel: 0.004 }),
  ),
  ...[-0.09, -0.03, 0.03, 0.09].map((z) =>
    b(x, t - 0.025, z, w - 0.06, 0.02, 0.04, K_PINE_SLAT, { ...kPine, bevel: 0.002 }),
  ),
];

/**
 * KALLSÖ bench with shoe storage, `w` wide (80 cm) and 38 cm deep, centred at x. `k` squeezes the height (56 cm at 1): the hall bench needs the seat under 0.54 m
 * so the bounds saved plans were placed with stay put (src/features/catalog/domain/catalog-bounds-golden.json).
 * Each side is an A of two crossing legs (the depth is the A's span); two slatted shelves run between the legs, slats along the length.
 * Part order is part of the recipes (catalog-splits-kallso.utils.ts): seat 0, aprons 1-2, legs 3-6, shelves 7-12 and 13-18, gussets 19-20.
 */
export function kallsoBench(x: number, w: number, k = 1): Part[] {
  const D = 0.38,
    T = 0.03,
    top = 0.56 * k,
    legH = top - T,
    spread = 0.19,
    tilt = Math.atan(spread / legH),
    legLen = Math.hypot(spread, legH);
  const legs = [-1, 1].flatMap((sx) =>
    [-1, 1].map((s) =>
      b(
        x + sx * (w / 2 - 0.06),
        legH / 2,
        -s * (D / 2 - 0.03 - spread / 2),
        0.04,
        legLen,
        0.055,
        K_GREY,
        { ...kStain, r: [s * tilt, 0, 0] },
      ),
    ),
  );
  return [
    b(x, top - T / 2, 0, w, T, D, K_PINE, { ...kPine, bevel: 0.006 }),
    ...[-1, 1].map((s) =>
      b(x, top - T - 0.03, s * (D / 2 - 0.045), w - 0.08, 0.06, 0.02, K_PINE, {
        ...kPine,
        bevel: 0.004,
      }),
    ),
    ...legs,
    ...kallsoShelf(x, w, 0.12 * k),
    ...kallsoShelf(x, w, 0.31 * k),
    // the gusset where the legs cross under the top
    ...[-1, 1].map((sx) =>
      b(x + sx * (w / 2 - 0.06), top - T - 0.025, 0, 0.04, 0.05, 0.05, K_GREY, {
        ...kStain,
        detail: 1,
      }),
    ),
  ];
}

/** The screws through the legs: small enough to leave out of the multi-unit pieces. */
export const kallsoBenchScrews = (x: number, w: number): Part[] =>
  [-1, 1].flatMap((sx) =>
    [-1, 1].map((s) =>
      sp(x + sx * (w / 2 - 0.04), 0.3, -s * 0.053, 0.012, '#c8c8c8', { ...STEEL, detail: 2 }),
    ),
  );

/**
 * KALLSÖ hat rack, `w` wide (80 cm), 32 cm deep and 24 cm tall: a pine shelf on a grey back panel with two grey brackets, a pine rail hanging 7 cm below the shelf
 * on two black brackets and three black double hooks. `top` = height of the shelf's top face, `zBack` = the wall plane. 18 parts.
 */
export function kallsoRack(x: number, w: number, top: number, zBack: number): Part[] {
  const D = 0.32,
    T = 0.025,
    panelH = 0.215,
    panelT = 0.018,
    panelW = w - 0.06;
  const under = top - T;
  const zRail = zBack + 0.26;
  const bracket = (sx: number): Part[] => [
    b(
      x + sx * (panelW / 2 - 0.03),
      under - 0.095,
      zBack + panelT + 0.06,
      0.018,
      0.19,
      0.12,
      K_GREY,
      { ...kStain, bevel: 0.002 },
    ),
    b(
      x + sx * (panelW / 2 - 0.03),
      under - 0.045,
      zBack + panelT + 0.15,
      0.018,
      0.09,
      0.12,
      K_GREY,
      { ...kStain, bevel: 0.002 },
    ),
  ];
  const hook = (hx: number): Part[] => [
    cy(hx, under - 0.15, zBack + panelT + 0.006, 0.04, 0.012, K_BLACK, {
      ...BLACK_METAL,
      r: [PI2, 0, 0],
    }),
    b(hx, under - 0.15, zBack + panelT + 0.03, 0.012, 0.012, 0.05, K_BLACK, { ...BLACK_METAL }),
    sp(hx, under - 0.135, zBack + panelT + 0.052, 0.022, K_BLACK, { ...BLACK_METAL, detail: 2 }),
  ];
  return [
    b(x, top - T / 2, zBack + D / 2, w, T, D, K_PINE, { ...kPine, bevel: 0.006 }),
    b(x, under - panelH / 2, zBack + panelT / 2, panelW, panelH, panelT, K_GREY, {
      ...kStain,
      bevel: 0.002,
    }),
    ...bracket(-1),
    ...bracket(1),
    cy(x, under - 0.07, zRail, 0.025, panelW - 0.02, '#d9ac66', { ...WOOD, r: [0, 0, PI2] }),
    ...[-1, 1].map((sx) =>
      b(x + sx * (panelW / 2 - 0.005), under - 0.035, zRail, 0.012, 0.07, 0.03, K_BLACK, {
        ...BLACK_METAL,
      }),
    ),
    ...[-1, 0, 1].flatMap((i) => hook(x + i * w * 0.35)),
  ];
}

/** One loose shoe lying along z at x: sole, toe and vamp, heel cup. Heights: sole 2.4 cm, the heel cup reaches 9 cm. */
const shoe = (x: number, c: string): Part[] => [
  b(x, 0.012, 0, 0.095, 0.024, 0.27, '#1d1e20', { ...RUBBER, bevel: 0.01 }),
  b(x, 0.04, 0.045, 0.088, 0.05, 0.17, c, { ...LEATHER, bevel: 0.02, detail: 1 }),
  b(x, 0.056, -0.075, 0.085, 0.066, 0.1, c, { ...LEATHER, bevel: 0.022, detail: 1 }),
];

/**
 * The pieces KALLSÖ is sold or laid out as, one each (the drawer unit and the hall remnants come from the split recipes of the legacy composites,
 * catalog-splits-kallso.utils.ts, so they are not retyped here).
 */
export const KALLSO_ITEMS: Record<string, Def> = {
  // fits between the legs of the KALLSÖ bench (inner face of the legs at 32 cm) and under its aprons (47 cm): the bench's own shoe shelves, as a unit that stands alone
  lv_kallso_shoe_storage: {
    label: 'Slatted shoe storage, 2 shelves and top (fits under the KALLSÖ bench) 64 x 30 cm',
    brand: 'Generic',
    cat: 'Living',
    w: 0.64,
    d: 0.3,
    h: 0.41,
    tags: 'kallso kallsö shoe storage rack shelf slatted pine grey hall entryway under bench',
    parts: [
      ...[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) =>
          b(sx * 0.3, 0.2, sz * 0.13, 0.04, 0.4, 0.04, K_GREY, { ...kStain, bevel: 0.003 }),
        ),
      ),
      ...kallsoShelf(0, 0.6, 0.12),
      ...kallsoShelf(0, 0.6, 0.27),
      b(0, 0.4, 0, 0.64, 0.02, 0.3, K_PINE, { ...kPine, bevel: 0.005 }),
    ],
  },
  lv_kallso_seat_pad: {
    label: 'Bench seat pad, green 25 x 33 cm',
    brand: 'Generic',
    cat: 'Living',
    w: 0.25,
    d: 0.33,
    h: 0.04,
    perch: true,
    tags: 'bench seat pad cushion kallso kallsö hall entryway green',
    parts: [cushion(0, 0.02, 0, 0.25, 0.04, 0.33, K_PAD, { m: true })],
  },
  lv_shoes_pair_black: {
    label: 'Pair of shoes, black',
    brand: 'Generic',
    cat: 'Living',
    w: 0.235,
    d: 0.27,
    h: 0.09,
    perch: true,
    tags: 'shoes pair sneakers footwear hall entryway shoe rack black',
    parts: [...shoe(-0.07, '#3a3d42'), ...shoe(0.07, '#3a3d42')],
  },
};
