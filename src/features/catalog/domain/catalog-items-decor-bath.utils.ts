import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import {
  b,
  BRASS,
  BRASS_OPT,
  CERAMIC,
  CHROME,
  cy,
  dishProfile,
  GLASS,
  item,
  MATT,
  PLASTIC,
  turned,
  WAX,
  WOOD,
  type Opt,
} from './catalog-items-decor-kit.utils';

// Bathroom pieces: pump dispensers, toothbrush cups and a basin tray. Each rests on a basin edge or shelf.

const BASIN = '#f1eee6';

/** Pump bottle standing at (x, z): body lathe `r` wide and `h` tall, collar, stem and a spout pointing +x. */
function dispenser(
  x: number,
  z: number,
  r: number,
  h: number,
  c: string,
  o: Opt,
  pump: string,
  pumpO: Opt,
): Part[] {
  return [
    turned(
      x,
      0,
      z,
      [
        [r * 0.85, 0],
        [r, 0.01],
        [r, h * 0.82],
        [r * 0.6, h * 0.94],
        [r * 0.5, h],
      ],
      c,
      { bevel: 0, ...o },
    ),
    cy(x, h + 0.006, z, r * 0.9, 0.012, pump, pumpO),
    cy(x, h + 0.03, z, 0.012, 0.036, pump, pumpO),
    b(x + 0.012, h + 0.052, z, 0.05, 0.014, 0.018, pump, { bevel: 0.004, ...pumpO }),
  ];
}

const dispenserItem = (
  label: string,
  tags: string,
  c: string,
  o: Opt,
  pump: string,
  pumpO: Opt,
): Def =>
  item(
    'Bathroom',
    label,
    `soap lotion pump bottle ${tags}`,
    dispenser(0, 0, 0.035, 0.15, c, o, pump, pumpO),
  );

/** A toothbrush leaning out of a cup from its foot at (x, 0.02, z) by `lean` radians. */
function brush(x: number, z: number, lean: number, c: string): Part[] {
  const s = Math.sin(lean);
  const k = Math.cos(lean);
  return [
    cy(x + 0.075 * s, 0.02 + 0.075 * k, z, 0.014, 0.15, c, { ...PLASTIC, r: [0, 0, -lean] }),
    b(x + 0.16 * s, 0.02 + 0.16 * k, z, 0.016, 0.04, 0.01, c, {
      ...PLASTIC,
      bevel: 0.003,
      r: [0, 0, -lean],
    }),
    b(x + 0.18 * s, 0.02 + 0.178 * k, z + 0.007, 0.013, 0.02, 0.008, '#f4f1ea', {
      ...MATT,
      bevel: 0,
      r: [0, 0, -lean],
      detail: 2,
    }),
  ];
}

const cup = (x: number, z: number, c: string, o: Opt, brushes: string[]): Part[] => [
  turned(x, 0, z, dishProfile(0.037, 0.095, 0.004, 0.008), c, { bevel: 0, ...o }),
  ...brushes.flatMap((bc, i) =>
    brush(x + (i - 0.5 * (brushes.length - 1)) * 0.02, z, (i % 2 ? -1 : 1) * 0.14, bc),
  ),
];

const electricBrush = (): Part[] => [
  cy(0, 0.02, 0, 0.07, 0.04, '#f4f1ea', { ...PLASTIC, bevel: 0.004 }),
  b(0, 0.028, 0.034, 0.012, 0.005, 0.002, '#46c878', { glow: true }),
  cy(0, 0.13, -0.008, 0.026, 0.18, '#f4f1ea', { ...PLASTIC, bevel: 0.004 }),
  cy(0, 0.1, -0.008, 0.028, 0.03, '#2e6da4', { ...PLASTIC, bevel: 0 }),
  b(0, 0.235, -0.008, 0.02, 0.034, 0.012, '#f4f1ea', { ...PLASTIC, bevel: 0.004 }),
  b(0, 0.24, 0.0, 0.016, 0.024, 0.01, '#2e6da4', { ...MATT, bevel: 0, detail: 2 }),
];

const setOnTray = (): Part[] => {
  const tray = { ...WOOD, bevel: 0.003, m: true as const };
  return [
    b(0, 0.009, 0, 0.3, 0.018, 0.13, '#b98a55', tray),
    ...dispenser(-0.085, 0, 0.032, 0.14, BASIN, CERAMIC, BRASS, BRASS_OPT).map((p) => ({
      ...p,
      p: [p.p[0], p.p[1] + 0.018, p.p[2]] as [number, number, number],
    })),
    ...cup(0.0, 0.0, BASIN, CERAMIC, ['#2e6da4']).map((p) => ({
      ...p,
      p: [p.p[0], p.p[1] + 0.018, p.p[2]] as [number, number, number],
    })),
    b(0.09, 0.0285, 0.0, 0.085, 0.021, 0.055, '#e9d4c0', { ...WAX, bevel: 0.008, r: [0, 0.3, 0] }),
    b(0.09, 0.0285, 0.0, 0.07, 0.002, 0.03, '#d9a77e', { detail: 2, r: [0, 0.3, 0] }),
  ];
};

export const ITEMS_DECOR_BATH: Record<string, Def> = {
  it_bath_dispenser_white: dispenserItem(
    'Soap dispenser, white ceramic 8 x 21',
    'ceramic sink kitchen hand wash',
    BASIN,
    CERAMIC,
    '#b8bcc2',
    CHROME,
  ),
  it_bath_dispenser_black: dispenserItem(
    'Soap dispenser, matt black 8 x 21',
    'modern sink kitchen hand wash',
    '#26282c',
    MATT,
    '#b99a4e',
    BRASS_OPT,
  ),
  it_bath_dispenser_amber: dispenserItem(
    'Soap dispenser, amber glass with brass pump 8 x 21',
    'apothecary sink kitchen hand wash',
    '#b8722e',
    GLASS,
    '#b99a4e',
    BRASS_OPT,
  ),
  it_bath_cup_white: item(
    'Bathroom',
    'Toothbrush cup, white ceramic with two brushes 8 x 20',
    'tumbler holder basin teeth',
    cup(0, 0, BASIN, CERAMIC, ['#2e6da4', '#e66f9a']),
  ),
  it_bath_cup_sage: item(
    'Bathroom',
    'Toothbrush cup, sage stoneware with two brushes 8 x 20',
    'tumbler holder basin teeth',
    cup(0, 0, '#9fb39a', { ...CERAMIC, rough: 0.5 }, ['#f4f1ea', '#c9a46b']),
  ),
  it_bath_toothbrush_electric: item(
    'Bathroom',
    'Electric toothbrush on its charger 7 x 26',
    'charging dock oral basin teeth',
    electricBrush(),
  ),
  it_bath_set_tray: item(
    'Bathroom',
    'Basin tray with dispenser, cup and soap 30 x 13',
    'vanity sink set organiser',
    setOnTray(),
  ),
};
