import type { Def, Part } from './catalog.utils';
import {
  b,
  cy,
  STEEL,
  DSTEEL,
  GRAPHITE,
  BLACK,
  GLASS,
  CHROME,
} from './catalog-appliances-parts.utils';
import { kdef, kn } from './catalog-kitchen-kit.utils';

// Built-in cooking modules (60 cm niche: the front plane sits at z = 0.255 like `ap_oven_built_in`) and the countertop mini oven. Each stands on y = 0 and is
// lifted to its niche by `elev`, so any kitchen unit with a free bay can take it. Glow parts light with the linked Home Assistant entity.
const CAT = 'Appliances';
const TAGS = 'oven cooking kitchen built-in';
const ZF = 0.255;
const hbar = (x: number, y: number, len: number, z = 0.277) => [
  b(x, y, z, len, 0.018, 0.018, CHROME, { bevel: 0.007 }),
  ...[-1, 1].map((s) => b(x + s * (len / 2 - 0.03), y, z - 0.012, 0.018, 0.018, 0.018, CHROME)),
];

/** The steel body of a built-in module of height `h`, standing on `y0`. */
const body = (y0: number, h: number, d = 0.53): Part =>
  b(0, y0 + h / 2, -0.02, 0.6, h, d, STEEL, { m: true, bevel: 0.008 });

/** A glass oven door between two heights with a dark window and a handle across its top. */
const door = (y1: number, y2: number, window = '#0b0c0e'): Part[] => {
  const c = (y1 + y2) / 2;
  const h = y2 - y1;
  return [
    b(0, c, ZF, 0.58, h, 0.02, GLASS),
    b(0, c, ZF + 0.011, 0.46, h - 0.1, 0.006, window),
    ...hbar(0, y2 - 0.03, 0.48),
  ];
};

/** A control strip across the top of a module: display lamp and knobs. */
const strip = (top: number, knobs: number[], hs = 0.1): Part[] => [
  b(0, top - hs / 2, ZF, 0.6, hs, 0.02, GRAPHITE),
  b(0, top - hs / 2 + 0.005, 0.267, 0.12, 0.03, 0.004, GLASS, { glow: true }),
  ...knobs.map((x) => kn(x, top - hs / 2, 0.275, 0.035)),
  b(0, top - hs, ZF, 0.6, 0.006, 0.02, '#6f7378'),
];

const double: Part[] = [
  body(0, 0.9),
  ...strip(0.9, [-0.22, -0.14, 0.14, 0.22], 0.09),
  ...door(0.015, 0.415),
  ...door(0.425, 0.805),
  b(0, 0.42, ZF, 0.6, 0.006, 0.02, '#6f7378'),
];

const compact: Part[] = [
  body(0, 0.45),
  ...strip(0.45, [-0.2, -0.13, 0.13, 0.2]),
  ...door(0.015, 0.345),
];

const steam: Part[] = [
  body(0, 0.45),
  b(0, 0.395, ZF, 0.6, 0.1, 0.02, GLASS),
  b(0, 0.4, 0.267, 0.2, 0.04, 0.004, GLASS, { glow: true }), // large display
  ...[-0.24, 0.24].map((x) => kn(x, 0.395, 0.275, 0.04, STEEL)),
  b(0.13, 0.395, 0.267, 0.06, 0.03, 0.004, '#9fc9e6'), // water tank window
  b(0, 0.345, ZF, 0.6, 0.006, 0.02, '#6f7378'),
  ...door(0.015, 0.34, '#10161c'),
  b(0, 0.19, 0.267, 0.46, 0.004, 0.004, '#2a323a'), // steam vent slot along the door
];

const combi: Part[] = [
  body(0, 0.45),
  b(0.22, 0.225, ZF, 0.16, 0.43, 0.02, GRAPHITE), // side control column
  b(0.22, 0.34, 0.267, 0.1, 0.04, 0.004, GLASS, { glow: true }),
  kn(0.22, 0.25, 0.275, 0.06, STEEL),
  ...[0.14, 0.18, 0.22, 0.26, 0.3].map((x, i) =>
    b(x, 0.16 + (i % 2) * 0.03, 0.268, 0.025, 0.018, 0.004, DSTEEL),
  ),
  b(-0.08, 0.225, ZF, 0.42, 0.4, 0.02, GLASS),
  b(-0.08, 0.235, ZF + 0.011, 0.34, 0.26, 0.006, '#0b0c0e'),
  ...[-0.2, -0.14, -0.08, -0.02, 0.04].map((x) =>
    b(x, 0.235, ZF + 0.0145, 0.004, 0.24, 0.003, '#2a2c30', { detail: 1 }),
  ), // microwave mesh on the window
  ...hbar(-0.08, 0.05, 0.36),
];

const warmingDrawer: Part[] = [
  b(0, 0.065, -0.02, 0.6, 0.13, 0.53, STEEL, { m: true, bevel: 0.006 }),
  b(0, 0.065, ZF, 0.58, 0.12, 0.02, GLASS),
  b(0, 0.065, ZF + 0.011, 0.42, 0.014, 0.01, CHROME), // pull
  b(0.23, 0.095, 0.267, 0.05, 0.012, 0.004, '#e0553a', { glow: true }),
  b(-0.2, 0.095, 0.267, 0.1, 0.02, 0.004, DSTEEL),
];

const coffee: Part[] = [
  b(0, 0.225, -0.015, 0.6, 0.45, 0.43, STEEL, { m: true, bevel: 0.006 }),
  b(0, 0.225, 0.2, 0.58, 0.43, 0.02, GLASS),
  b(0, 0.395, 0.212, 0.3, 0.04, 0.004, GLASS, { glow: true }), // display
  ...[-0.22, -0.18, 0.18, 0.22].map((x) => b(x, 0.395, 0.212, 0.025, 0.025, 0.004, DSTEEL)),
  b(0, 0.22, 0.212, 0.34, 0.22, 0.006, '#0b0c0e'), // dark niche
  b(0, 0.3, 0.22, 0.12, 0.05, 0.05, GRAPHITE), // brew head
  ...[-0.015, 0.015].map((x) => cy(x, 0.265, 0.23, 0.012, 0.03, CHROME)),
  b(0, 0.125, 0.205, 0.3, 0.012, 0.05, STEEL), // cup tray
  ...[-0.1, -0.05, 0, 0.05, 0.1].map((x) =>
    b(x, 0.1315, 0.205, 0.006, 0.002, 0.04, GRAPHITE, { detail: 1 }),
  ),
];

// Countertop mini oven: feet, glass door with a glowing element line, knobs in the right strip.
const mini: Part[] = [
  ...[-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => cy(sx * 0.19, 0.008, sz * 0.12, 0.035, 0.016, BLACK)),
  ),
  b(0, 0.15, -0.01, 0.46, 0.27, 0.32, '#2b2d31', { m: true, bevel: 0.015 }),
  b(-0.04, 0.15, 0.162, 0.34, 0.22, 0.016, GLASS),
  b(-0.04, 0.15, 0.171, 0.28, 0.15, 0.004, '#0b0c0e'),
  ...[0.12, 0.18].map((y) => b(-0.04, y, 0.174, 0.26, 0.004, 0.004, '#e0553a', { glow: true })),
  b(0.19, 0.15, 0.162, 0.07, 0.25, 0.016, GRAPHITE),
  ...[0.2, 0.15, 0.1].map((y) => kn(0.19, y, 0.172, 0.04, STEEL)),
  b(-0.04, 0.265, 0.16, 0.3, 0.016, 0.016, CHROME, { bevel: 0.006 }), // handle on top of the door
  ...[-0.12, -0.04, 0.04, 0.12].map((x) =>
    b(x, 0.287, -0.05, 0.05, 0.002, 0.012, '#0c0c0e', { detail: 1 }),
  ),
];

const mod = (label: string, h: number, parts: Part[], tags: string, more?: Partial<Def>): Def =>
  kdef(CAT, label, 0.6, 0.57, h, parts, `${TAGS} ${tags}`, more);

export const KITCHEN_OVENS: Record<string, Def> = {
  kt_oven_double: mod('Built-in double oven, 60 cm', 0.9, double, 'double two ovens'),
  kt_oven_compact: mod('Built-in compact oven, 45 cm', 0.45, compact, 'compact small half height'),
  kt_oven_steam: mod('Built-in steam oven, 45 cm', 0.45, steam, 'steam steamer combi compact'),
  kt_oven_combi_microwave: mod(
    'Built-in combi microwave oven, 45 cm',
    0.45,
    combi,
    'microwave combi grill compact',
  ),
  kt_warming_drawer: mod(
    'Built-in warming drawer, 60 cm',
    0.14,
    warmingDrawer,
    'warming drawer plate warmer',
    {
      perch: true,
    },
  ),
  kt_coffee_built_in: kdef(
    CAT,
    'Built-in coffee machine, 60 cm',
    0.6,
    0.46,
    0.45,
    coffee,
    'coffee espresso machine built-in kitchen bean cup',
    { perch: true },
  ),
  kt_oven_mini_countertop: kdef(
    CAT,
    'Countertop mini oven',
    0.46,
    0.34,
    0.3,
    mini,
    'oven mini countertop toaster oven small baking cooking kitchen',
    { perch: true },
  ),
};
