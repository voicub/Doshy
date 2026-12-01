// Bathroom textiles as separate items: folded, stacked and rolled towels, a bath sheet, bath robes and slippers.
import type { Def, Part } from './catalog.utils';
import { b, cy, FAB } from './parts-kit.utils';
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
const BAND = '#d9d4c7';

/** Bath towel folded in thirds and in half: a pad of layers with a woven border band on the front. */
function towelFolded(c: string, col: string, band = shade(c, -0.15)): Def {
  return mk(
    `Bath towel, ${col} folded`,
    'Bathroom',
    [
      b(0, 0.04, 0, 0.5, 0.08, 0.34, c, { ...FAB, bevel: 0.022 }),
      line(0, 0.045, 0.172, 0.46, 0.008, 0.006, shade(c, -0.08)),
      line(0, 0.07, 0.172, 0.46, 0.008, 0.006, shade(c, -0.08)),
      b(0, 0.04, 0.17, 0.48, 0.05, 0.012, band, { ...FAB, detail: 1, bevel: 0 }),
    ],
    'towel bath folded bathroom cotton terry',
  );
}

/** Three folded towels piled up, each in its own colour and a touch askew. */
function towelStack(cs: string[], name: string): Def {
  return mk(
    `Towel stack, ${name}`,
    'Bathroom',
    [
      ...cs.map((c, i) =>
        b(0.005 * (i - 1), 0.035 + i * 0.07, 0, 0.5 - i * 0.01, 0.07, 0.34, c, {
          ...FAB,
          bevel: 0.02,
          r: [0, (i - 1) * 0.04, 0],
        }),
      ),
      ...cs.map((c, i) => line(0, 0.035 + i * 0.07, 0.172, 0.44, 0.008, 0.006, shade(c, -0.12))),
    ],
    'towel stack pile bath towels set bathroom folded',
  );
}

/** Three towels rolled up and lined in a row, with a ring tie each. */
function towelRolls(cs: string[], name: string): Def {
  return mk(
    `Rolled towels, ${name}`,
    'Bathroom',
    cs.flatMap((c, i) => {
      const x = (i - (cs.length - 1) / 2) * 0.115;
      return [
        cy(x, 0.055, 0, 0.11, 0.34, c, { ...FAB, r: [Math.PI / 2, 0, 0] }),
        cy(x, 0.055, 0, 0.116, 0.03, shade(c, -0.2), { ...FAB, r: [Math.PI / 2, 0, 0], detail: 1 }),
        cy(x, 0.055, 0.171, 0.07, 0.004, shade(c, 0.2), {
          ...FAB,
          r: [Math.PI / 2, 0, 0],
          detail: 1,
        }),
      ];
    }),
    'towel rolled rolls spa bathroom guest towels set',
  );
}

function handTowel(c: string, col: string): Def {
  return mk(
    `Hand towel, ${col} folded`,
    'Bathroom',
    [
      b(0, 0.03, 0, 0.3, 0.06, 0.2, c, { ...FAB, bevel: 0.016 }),
      b(0, 0.03, 0.101, 0.28, 0.034, 0.008, shade(c, -0.15), { ...FAB, detail: 1, bevel: 0 }),
    ],
    'towel hand guest kitchen bathroom folded small',
  );
}

/** Bath sheet draped as a thick layer (e.g. over a sun lounger or bed end). */
function bathSheet(c: string, col: string): Def {
  return mk(
    `Bath sheet, ${col} 90 x 150`,
    'Bathroom',
    [
      b(0, 0.02, 0, 0.9, 0.04, 1.5, c, { ...FAB, bevel: 0.016 }),
      line(0, 0.042, 0.66, 0.84, 0.004, 0.05, shade(c, -0.12)),
      line(0, 0.042, -0.66, 0.84, 0.004, 0.05, shade(c, -0.12)),
    ],
    'bath sheet towel large beach towel draped lounger',
  );
}

/** Bath robe folded: body slab, shawl collar, rolled belt, cuffs. */
function robe(c: string, col: string): Def {
  return mk(
    `Bath robe, ${col} folded`,
    'Bathroom',
    [
      b(0, 0.065, 0, 0.4, 0.13, 0.34, c, { ...FAB, bevel: 0.035 }),
      b(0, 0.1, 0.12, 0.32, 0.05, 0.1, shade(c, 0.1), { ...FAB, bevel: 0.02 }),
      b(-0.18, 0.07, 0.0, 0.05, 0.1, 0.3, shade(c, -0.08), { ...FAB, detail: 1, bevel: 0.02 }),
      cy(0.05, 0.145, -0.04, 0.045, 0.3, shade(c, -0.12), { ...FAB, r: [0, 0, Math.PI / 2] }),
    ],
    'robe bathrobe dressing gown spa hotel folded bathroom',
  );
}

/** Pair of slippers: sole, toe cap, heel strap. */
function slippers(c: string, sole: string, col: string): Def {
  const one = (x: number): Part[] => [
    b(x, 0.01, 0, 0.1, 0.02, 0.27, sole, { ...FAB, bevel: 0.008 }),
    b(x, 0.04, 0.045, 0.1, 0.04, 0.17, c, { ...FAB, bevel: 0.02 }),
    b(x, 0.04, -0.1, 0.1, 0.04, 0.06, c, { ...FAB, bevel: 0.015 }),
    line(x, 0.062, 0.0, 0.07, 0.006, 0.02, shade(c, 0.15)),
  ];
  return mk(
    `Slippers, ${col} pair`,
    'Bathroom',
    [...one(-0.07), ...one(0.07)],
    'slippers pair house shoes spa hotel indoor footwear',
  );
}

export const ITEMS_SOFT_BATH: Record<string, Def> = defs([
  ['towel_bath_white', towelFolded('#f2efe8', 'white', BAND)],
  ['towel_bath_grey', towelFolded('#9a9da1', 'grey')],
  ['towel_bath_navy', towelFolded('#2f4260', 'navy')],
  ['towel_bath_sage', towelFolded('#a8b5a0', 'sage')],
  ['towel_bath_terracotta', towelFolded('#b8643e', 'terracotta')],
  ['towel_bath_sand', towelFolded('#d8c9ac', 'sand')],
  ['towel_stack_neutral', towelStack(['#f2efe8', '#c9c3b5', '#d8c9ac'], 'white, stone and sand')],
  ['towel_stack_spa', towelStack(['#a8b5a0', '#d9e0d4', '#f2efe8'], 'sage and white')],
  ['towel_rolls_white', towelRolls(['#f2efe8', '#f2efe8', '#f2efe8'], 'white')],
  ['towel_rolls_mixed', towelRolls(['#9a9da1', '#d8c9ac', '#a8b5a0'], 'grey, sand and sage')],
  ['towel_hand_white', handTowel('#f2efe8', 'white')],
  ['towel_hand_grey', handTowel('#9a9da1', 'grey')],
  ['towel_hand_blue', handTowel('#7f9bb3', 'blue')],
  ['towel_sheet_white', bathSheet('#f2efe8', 'white')],
  ['towel_sheet_aqua', bathSheet('#6fa3a8', 'aqua')],
  ['robe_bath_white', robe('#f2efe8', 'white')],
  ['robe_bath_grey', robe('#8d9096', 'grey')],
  ['slippers_spa_white', slippers('#f2efe8', '#d9d4c7', 'white terry')],
  ['slippers_knit_grey', slippers('#8d9096', '#3a3d42', 'grey knit')],
]);
