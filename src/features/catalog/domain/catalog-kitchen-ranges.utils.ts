import type { Def, Part } from './catalog.utils';
import { b, STEEL, DSTEEL, GRAPHITE, BLACK, GLASS, CHROME } from './catalog-appliances-parts.utils';
import {
  BRASS,
  kdef,
  liftParts,
  kn,
  gasSurface,
  radiantSurface,
  inductionSurface,
  type Zone,
} from './catalog-kitchen-kit.utils';

// Freestanding range cookers: oven below, hob on top, floor standing (not perched). The hob surface is the same burner and zone kit the hob items use,
// lifted onto the body top. Front plane of the doors at z = 0.29 like `ap_stove_60` and `ap_range_90`.
const CAT = 'Appliances';
const TAGS = 'range cooker stove oven cooktop hob kitchen freestanding';
const GAP = '#6f7378';
const hbar = (x: number, y: number, len: number, c = CHROME) =>
  b(x, y, 0.307, len, 0.018, 0.018, c, { bevel: 0.007 });

/** An oven door with its window and handle. */
const door = (x: number, y: number, w: number, h: number): Part[] => [
  b(x, y, 0.29, w, h, 0.02, GLASS),
  b(x, y - 0.02, 0.302, w - 0.1, h - 0.14, 0.006, '#0b0c0e'),
  hbar(x, y + h / 2 - 0.04, w - 0.04),
];

const plinth = (w: number): Part => b(0, 0.04, 0, w - 0.04, 0.08, 0.58, BLACK);

const ELEC60: Zone[] = [
  [-0.15, -0.13, 0.17],
  [0.15, -0.13, 0.2],
  [-0.15, 0.09, 0.2],
  [0.15, 0.09, 0.145],
];
const IND90: Zone[] = [
  [-0.3, -0.13, 0.2],
  [-0.3, 0.1, 0.17],
  [0.3, -0.13, 0.2],
  [0.3, 0.1, 0.17],
  [0, -0.02, 0.26],
];
const GAS110: Zone[] = [
  [-0.38, -0.12, 0.075],
  [-0.38, 0.1, 0.1],
  [0, 0.0, 0.13],
  [0.38, -0.12, 0.1],
  [0.38, 0.1, 0.075],
];

const electric60: Part[] = [
  plinth(0.6),
  b(0, 0.46, -0.02, 0.6, 0.76, 0.6, STEEL, { m: true, bevel: 0.006 }),
  b(0, 0.88, -0.02, 0.6, 0.02, 0.6, GLASS, { rough: 0.08 }),
  ...liftParts(radiantSurface(ELEC60), 0.89),
  b(0, 0.935, -0.3, 0.6, 0.06, 0.02, STEEL, { m: true }), // upstand
  b(0, 0.8, 0.29, 0.6, 0.1, 0.02, GRAPHITE),
  ...[-0.21, -0.07, 0.07, 0.21].map((x) => kn(x, 0.8, 0.31, 0.045, '#2a2c30')),
  b(0, 0.835, 0.301, 0.1, 0.02, 0.004, GLASS, { glow: true }),
  ...door(0, 0.42, 0.52, 0.46),
  b(0, 0.1, 0.29, 0.56, 0.1, 0.02, STEEL, { m: true }), // storage drawer
  b(0, 0.115, 0.303, 0.3, 0.014, 0.01, DSTEEL),
];

const electric90: Part[] = [
  plinth(0.9),
  b(0, 0.47, -0.02, 0.9, 0.78, 0.62, STEEL, { m: true, bevel: 0.006 }),
  b(0, 0.88, -0.02, 0.9, 0.04, 0.62, GLASS, { rough: 0.08 }),
  ...liftParts(inductionSurface(IND90), 0.9),
  b(0, 0.93, -0.3, 0.9, 0.06, 0.02, STEEL, { m: true }),
  b(0, 0.8, 0.29, 0.9, 0.1, 0.03, STEEL, { m: true }),
  ...[-0.32, -0.16, 0.16, 0.32].map((x) => kn(x, 0.8, 0.31, 0.04)),
  b(0, 0.8, 0.307, 0.12, 0.03, 0.004, GLASS, { glow: true }),
  ...door(-0.16, 0.42, 0.5, 0.58),
  ...door(0.28, 0.42, 0.3, 0.58),
  b(0.1, 0.42, 0.29, 0.008, 0.6, 0.02, GAP),
];

// 110 cm dual fuel: gas burners on top (one wok burner in the middle), three electric ovens below, brass knobs.
const dualFuel: Part[] = [
  plinth(1.1),
  b(0, 0.47, -0.02, 1.1, 0.78, 0.62, STEEL, { m: true, bevel: 0.006 }),
  b(0, 0.88, -0.02, 1.1, 0.04, 0.62, '#9ea3aa', { bevel: 0.004 }),
  ...liftParts(gasSurface(GAS110, 2), 0.9),
  b(0, 0.94, -0.3, 1.1, 0.08, 0.02, STEEL, { m: true }),
  b(0, 0.8, 0.29, 1.1, 0.1, 0.03, STEEL, { m: true }),
  ...[-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45].map((x) => kn(x, 0.8, 0.31, 0.045, BRASS)),
  b(0, 0.835, 0.307, 0.1, 0.02, 0.004, GLASS, { glow: true }),
  ...door(-0.28, 0.42, 0.5, 0.58),
  ...door(0.14, 0.42, 0.26, 0.58),
  ...door(0.4, 0.42, 0.24, 0.58),
  ...[-0.015, 0.27].map((x) => b(x, 0.42, 0.29, 0.008, 0.6, 0.02, GAP)),
];

const range = (label: string, w: number, d: number, h: number, parts: Part[], tags: string): Def =>
  kdef(CAT, label, w, d, h, parts, `${TAGS} ${tags}`);

export const KITCHEN_RANGES: Record<string, Def> = {
  kt_range_60_electric: range(
    'Range cooker, electric, 60 cm',
    0.6,
    0.64,
    0.96,
    electric60,
    'electric ceramic',
  ),
  kt_range_90_electric: range(
    'Range cooker, electric induction, 90 cm',
    0.9,
    0.66,
    0.96,
    electric90,
    'electric induction steel',
  ),
  kt_range_110_dual_fuel: range(
    'Range cooker, dual fuel, 110 cm',
    1.1,
    0.66,
    0.98,
    dualFuel,
    'dual fuel gas steel wok three ovens',
  ),
};
