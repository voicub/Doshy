import type { Def, Part } from './catalog.utils';
import { b, cy, STEEL, DSTEEL, GRAPHITE, GLASS } from './catalog-appliances-parts.utils';
import { kdef } from './catalog-kitchen-kit.utils';

// Standalone extractor hoods. The wall ones carry absolute heights (a hood hangs under a wall cabinet whose underside is at 1.4 m or on its own chimney) and
// are hidden when walls are lowered; the downdraft stands on a counter behind the hob. Lamps glow with the linked Home Assistant entity.
const CAT = 'Appliances';
const TAGS = 'hood extractor cooker hood fan vent kitchen';
const LAMP = '#dff0ff';

const lamps = (xs: number[], y: number, z: number): Part[] =>
  xs.map((x) => cy(x, y, z, 0.04, 0.004, LAMP, { glow: true }));

/** Flat hood hanging under a wall cabinet (underside at 1.4 m): steel body, a filter underneath, a sliding visor at the front. */
const slim = (w: number): Part[] => [
  b(0, 1.35, -0.04, w, 0.08, 0.24, STEEL, { m: true, bevel: 0.006 }),
  b(0, 1.35, 0.1, w, 0.08, 0.012, STEEL, { m: true }), // front face
  b(0, 1.322, 0.13, w - 0.04, 0.014, 0.06, GRAPHITE), // visor
  b(0, 1.309, -0.04, w - 0.1, 0.004, 0.2, GRAPHITE), // grease filter
  ...[-0.15, 0, 0.15].map((s) =>
    b(s * (w / 0.6), 1.3065, -0.04, 0.004, 0.002, 0.18, '#0b0c0e', { detail: 1 }),
  ),
  ...lamps(w > 0.7 ? [-0.25, 0, 0.25] : [-0.15, 0.15], 1.307, 0.05),
  b(w / 2 - 0.07, 1.35, 0.1065, 0.05, 0.012, 0.004, GLASS, { glow: true }), // switch light
];

// Pull-out hood: the visor is drawn half way out, a wide steel tray with the filter in it and its lamps.
const telescopic: Part[] = [
  b(0, 1.355, -0.12, 0.6, 0.09, 0.2, STEEL, { m: true, bevel: 0.006 }),
  b(0, 1.318, 0.1, 0.56, 0.018, 0.24, STEEL, { m: true }),
  b(0, 1.327, 0.225, 0.56, 0.036, 0.012, STEEL, { m: true }), // front lip of the tray
  b(0, 1.307, 0.1, 0.5, 0.004, 0.18, GRAPHITE), // filter
  ...[-0.18, -0.06, 0.06, 0.18].map((x) =>
    b(x, 1.304, 0.1, 0.004, 0.002, 0.16, '#0b0c0e', { detail: 1 }),
  ),
  ...lamps([-0.15, 0.15], 1.307, 0.19),
  b(0.2, 1.33, 0.2325, 0.07, 0.016, 0.004, GLASS, { glow: true }),
  b(-0.2, 1.33, 0.2325, 0.05, 0.02, 0.004, DSTEEL),
];

// Canopy: a wide sloping glass front on a steel frame, a chimney up the wall.
const SLOPE = Math.atan2(0.38, 0.4);
const canopy: Part[] = [
  b(0, 2.275, -0.15, 0.36, 0.55, 0.2, STEEL, { m: true, bevel: 0.006 }), // chimney
  b(0, 1.81, 0.02, 0.9, 0.012, Math.hypot(0.38, 0.4), '#1b242d', {
    r: [SLOPE, 0, 0],
    glass: true,
    rough: 0.05,
  }),
  ...[-1, 1].map((s) =>
    b(s * 0.447, 1.81, 0.02, 0.014, 0.024, Math.hypot(0.38, 0.4), STEEL, { r: [SLOPE, 0, 0] }),
  ),
  b(0, 1.62, 0.22, 0.9, 0.04, 0.03, STEEL, { m: true }), // front rail
  b(0, 1.995, -0.185, 0.9, 0.04, 0.07, STEEL, { m: true }), // back rail on the wall
  b(0, 1.598, 0.02, 0.82, 0.004, 0.4, GRAPHITE),
  ...[-0.3, -0.15, 0, 0.15, 0.3].map((x) =>
    b(x, 1.5955, 0.02, 0.004, 0.002, 0.36, '#0b0c0e', { detail: 1 }),
  ),
  ...lamps([-0.25, 0.25], 1.595, 0.02),
  b(0.3, 1.62, 0.237, 0.1, 0.02, 0.004, GLASS, { glow: true }),
];

// Downdraft: a pop-up vent standing behind a hob, raised.
const downdraft: Part[] = [
  b(0, 0.015, 0, 0.6, 0.03, 0.12, STEEL, { m: true, bevel: 0.004 }),
  b(0, 0.215, 0, 0.58, 0.37, 0.05, STEEL, { m: true, bevel: 0.004 }),
  b(0, 0.375, 0.026, 0.5, 0.03, 0.004, '#0b0c0e'), // intake slot
  ...[-0.2, -0.1, 0, 0.1, 0.2].map((x) =>
    b(x, 0.375, 0.0285, 0.004, 0.028, 0.002, GRAPHITE, { detail: 1 }),
  ),
  b(0, 0.405, 0.0, 0.58, 0.01, 0.05, GRAPHITE), // top cap
  b(0, 0.03, 0.05, 0.5, 0.01, 0.014, GRAPHITE), // base flange
  b(0.22, 0.2, 0.026, 0.07, 0.016, 0.004, GLASS, { glow: true }),
  ...[-0.22, -0.18].map((x) => b(x, 0.2, 0.026, 0.025, 0.025, 0.004, DSTEEL)),
];

export const KITCHEN_HOODS: Record<string, Def> = {
  kt_hood_slim_60: kdef(
    CAT,
    'Slim hood under a cabinet, 60 cm',
    0.6,
    0.32,
    1.4,
    slim(0.6),
    `${TAGS} slim under cabinet`,
    { wall: true },
  ),
  kt_hood_slim_90: kdef(
    CAT,
    'Slim hood under a cabinet, 90 cm',
    0.9,
    0.32,
    1.4,
    slim(0.9),
    `${TAGS} slim under cabinet wide`,
    { wall: true },
  ),
  kt_hood_telescopic_60: kdef(
    CAT,
    'Pull-out hood, 60 cm',
    0.6,
    0.46,
    1.4,
    telescopic,
    `${TAGS} telescopic pull-out retractable`,
    { wall: true },
  ),
  kt_hood_canopy_90: kdef(
    CAT,
    'Canopy hood, glass, 90 cm',
    0.9,
    0.5,
    2.55,
    canopy,
    `${TAGS} canopy chimney glass wall`,
    { wall: true },
  ),
  kt_hood_downdraft_60: kdef(
    CAT,
    'Downdraft extractor, raised, 60 cm',
    0.6,
    0.12,
    0.42,
    downdraft,
    `${TAGS} downdraft pop-up behind hob back wall counter`,
    { perch: true },
  ),
};
