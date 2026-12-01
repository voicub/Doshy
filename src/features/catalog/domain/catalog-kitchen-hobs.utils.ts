import type { Def, Part } from './catalog.utils';
import { b, cy, STEEL, DSTEEL, BLACK, GLASS } from './catalog-appliances-parts.utils';
import {
  CAST,
  kdef,
  liftParts,
  kn,
  gasSurface,
  radiantSurface,
  inductionSurface,
  rectZone,
  slider,
  topKnob,
  type Zone,
} from './catalog-kitchen-kit.utils';

// Standalone hobs and portable cookers. Each stands on y = 0 (the counter top it is lifted to) and is bound to a Home Assistant entity like any device:
// the burners and zones are `glow` parts that light while the entity is on. All of them rest on whatever surface is under them (`perch`).
const CAT = 'Appliances';
const W = 'stove cooktop hob plate burner cooking kitchen';
const D = 0.52;

const hob = (label: string, w: number, h: number, parts: Part[], tags: string, d = D): Def =>
  kdef(CAT, label, w, d, h, parts, `${W} ${tags}`, { perch: true });

const knobsAt = (xs: number[], y: number, z = 0.228) =>
  xs.flatMap((x) => liftParts(topKnob(x, z), y));

/** A glass slab hob: black glass `h` thick with softly rounded edges, nothing sticks out of it but the zones. */
const glassSlab = (w: number, h: number, d = D): Part =>
  b(0, h / 2, 0, w, h, d, GLASS, { bevel: 0.007, rough: 0.08 });

/** Steel-framed ceramic hob: a steel tray with the glass set into it. */
const framed = (w: number): Part[] => [
  b(0, 0.01, 0, w, 0.02, D, STEEL, { bevel: 0.004 }),
  b(0, 0.023, 0, w - 0.012, 0.006, D - 0.012, GLASS, { rough: 0.08 }),
];

const gasPlate = (w: number): Part => b(0, 0.015, 0, w, 0.03, D, STEEL, { bevel: 0.004 });

// ---- gas -------------------------------------------------------------------------------------------------------------------------------------------
const GAS4: Zone[] = [
  [-0.16, -0.11, 0.1],
  [0.16, -0.11, 0.075],
  [-0.16, 0.1, 0.075],
  [0.16, 0.1, 0.055],
];
const GAS5: Zone[] = [
  [-0.27, -0.11, 0.075],
  [-0.27, 0.1, 0.06],
  [0, 0.0, 0.13],
  [0.27, -0.11, 0.1],
  [0.27, 0.1, 0.075],
];
const DOMINO_GAS: Zone[] = [
  [0, -0.11, 0.1],
  [0, 0.1, 0.065],
];

// ---- electric and induction -----------------------------------------------------------------------------------------------------------------------
const CERAMIC4: Zone[] = [
  [-0.16, -0.1, 0.145],
  [0.16, -0.1, 0.18],
  [-0.16, 0.1, 0.18],
  [0.16, 0.1, 0.145],
];
const DOMINO_ELECTRIC: Zone[] = [
  [0, -0.1, 0.18],
  [0, 0.12, 0.145],
];
const DOMINO_INDUCTION: Zone[] = [
  [0, -0.1, 0.2],
  [0, 0.1, 0.18],
];
const SLAB = 0.04;

const induction5: Part[] = [
  glassSlab(0.8, SLAB),
  ...liftParts(
    [
      ...inductionSurface([
        [-0.3, -0.1, 0.2],
        [-0.3, 0.11, 0.17],
        [0.3, -0.1, 0.2],
        [0.3, 0.11, 0.17],
        [0, -0.02, 0.26],
      ]),
      ...slider(0, 0.225, 0.4),
    ],
    SLAB,
  ),
];

const flexInduction: Part[] = [
  glassSlab(0.9, SLAB),
  ...liftParts(
    [
      ...rectZone(-0.31, -0.1, 0.26, 0.22),
      ...rectZone(-0.31, 0.13, 0.26, 0.2),
      ...inductionSurface([
        [0, -0.09, 0.2],
        [0, 0.13, 0.18],
      ]),
      ...rectZone(0.31, 0.0, 0.26, 0.42),
      ...slider(0, 0.228, 0.5),
    ],
    SLAB,
  ),
];

// Frameless 60 cm with a flex zone on the right and the slider in the middle of the front edge: a different look from `ap_hob_induction`, which has a steel tray.
const inductionFlush: Part[] = [
  glassSlab(0.6, SLAB),
  ...liftParts(
    [
      ...inductionSurface([
        [-0.18, -0.1, 0.19],
        [-0.18, 0.11, 0.17],
      ]),
      ...rectZone(0.17, 0, 0.26, 0.4),
      ...slider(0, 0.225, 0.3),
    ],
    SLAB,
  ),
];

// ---- portable -------------------------------------------------------------------------------------------------------------------------------------
const portableInduction: Part[] = [
  ...[-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => cy(sx * 0.11, 0.005, sz * 0.15, 0.03, 0.01, BLACK)),
  ),
  b(0, 0.0275, 0, 0.28, 0.035, 0.36, BLACK, { bevel: 0.012 }),
  b(0, 0.048, 0, 0.268, 0.006, 0.348, GLASS, { rough: 0.08 }),
  ...[-1, 1].map((s) => b(s * 0.141, 0.028, 0, 0.002, 0.012, 0.2, '#0b0c0e', { detail: 1 })), // side vents
  ...liftParts([...inductionSurface([[0, -0.05, 0.2]]), ...slider(0, 0.14, 0.2)], 0.051),
];

const hotplate: Part[] = [
  ...[-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => cy(sx * 0.24, 0.006, sz * 0.1, 0.03, 0.012, BLACK)),
  ),
  b(0, 0.047, 0, 0.56, 0.07, 0.27, STEEL, { bevel: 0.008 }),
  ...[-1, 1].flatMap((s) => [
    cy(s * 0.14, 0.0825, -0.02, 0.2, 0.004, DSTEEL), // bezel
    cy(s * 0.14, 0.088, -0.02, 0.18, 0.012, CAST),
    cy(s * 0.14, 0.0945, -0.02, 0.14, 0.002, '#e0553a', { glow: true }),
    cy(s * 0.14, 0.096, -0.02, 0.04, 0.002, CAST),
    kn(s * 0.14, 0.045, 0.145, 0.04),
  ]),
  b(0, 0.06, 0.136, 0.03, 0.01, 0.004, '#e0553a', { glow: true }), // power lamp
];

const camping: Part[] = [
  ...[-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => cy(sx * 0.27, 0.006, sz * 0.12, 0.03, 0.012, BLACK)),
  ),
  b(0, 0.051, 0, 0.62, 0.078, 0.32, '#b8bcc2', { bevel: 0.008 }),
  b(0, 0.092, 0, 0.62, 0.004, 0.32, BLACK), // enamel top
  b(0, 0.13, -0.156, 0.62, 0.08, 0.012, STEEL), // wind guard
  ...[-1, 1].map((s) => b(s * 0.304, 0.115, -0.04, 0.012, 0.05, 0.24, STEEL)),
  ...liftParts(
    gasSurface([
      [-0.15, 0.0, 0.09],
      [0.15, 0.0, 0.09],
    ]),
    0.094,
  ),
  ...[-0.15, 0.15].map((x) => kn(x, 0.05, 0.16, 0.04)),
  b(0, 0.05, 0.162, 0.04, 0.02, 0.01, '#2a2c30', { detail: 2 }), // piezo igniter
];

export const KITCHEN_HOBS: Record<string, Def> = {
  kt_hob_gas_steel_4: hob(
    'Gas hob, stainless, 4 burners, 60 cm',
    0.6,
    0.07,
    [
      gasPlate(0.6),
      ...liftParts(gasSurface(GAS4), 0.03),
      ...knobsAt([-0.21, -0.07, 0.07, 0.21], 0.03),
    ],
    'gas stainless steel 4 burner',
  ),
  kt_hob_gas_wok_5: hob(
    'Gas hob, 5 burners with wok burner, 75 cm',
    0.75,
    0.07,
    [
      gasPlate(0.75),
      ...liftParts(gasSurface(GAS5, 2), 0.03),
      ...knobsAt([-0.3, -0.15, 0, 0.15, 0.3], 0.03),
    ],
    'gas wok 5 burner stainless',
  ),
  kt_hob_gas_domino_2: hob(
    'Gas hob domino, 2 burners, 30 cm',
    0.3,
    0.07,
    [gasPlate(0.3), ...liftParts(gasSurface(DOMINO_GAS), 0.03), ...knobsAt([-0.07, 0.07], 0.03)],
    'gas domino 2 burner small',
  ),
  kt_hob_ceramic_4: hob(
    'Electric ceramic hob, 4 radiant zones, 60 cm',
    0.6,
    0.046,
    [
      ...framed(0.6),
      ...liftParts(radiantSurface(CERAMIC4), 0.026),
      ...knobsAt([-0.21, -0.07, 0.07, 0.21], 0.026),
    ],
    'electric ceramic radiant glass 4 zone',
  ),
  kt_hob_electric_domino_2: hob(
    'Electric ceramic hob domino, 2 zones, 30 cm',
    0.3,
    0.046,
    [
      ...framed(0.3),
      ...liftParts(radiantSurface(DOMINO_ELECTRIC), 0.026),
      ...knobsAt([-0.07, 0.07], 0.026),
    ],
    'electric ceramic radiant glass domino 2 zone small',
  ),
  kt_hob_induction_domino_2: hob(
    'Induction hob domino, 2 zones, 30 cm',
    0.3,
    0.042,
    [
      glassSlab(0.3, SLAB),
      ...liftParts([...inductionSurface(DOMINO_INDUCTION), ...slider(0, 0.225, 0.2)], SLAB),
    ],
    'induction electric domino 2 zone black glass small',
  ),
  kt_hob_induction_flush_4: hob(
    'Induction hob, frameless with flex zone and slider, 60 cm',
    0.6,
    0.042,
    inductionFlush,
    'induction electric flex frameless slider black glass',
  ),
  kt_hob_induction_5: hob(
    'Induction hob, 5 zones, 80 cm',
    0.8,
    0.042,
    induction5,
    'induction electric 5 zone slider black glass',
  ),
  kt_hob_induction_flex_90: hob(
    'Flex induction hob, 90 cm',
    0.9,
    0.042,
    flexInduction,
    'induction electric flex bridge zones slider black glass',
  ),
  kt_hob_induction_portable: kdef(
    CAT,
    'Portable induction plate, single zone',
    0.28,
    0.36,
    0.052,
    portableInduction,
    `${W} induction electric portable single plate countertop`,
    { perch: true },
  ),
  kt_hob_hotplate_double: kdef(
    CAT,
    'Portable electric hotplate, double',
    0.56,
    0.3,
    0.098,
    hotplate,
    `${W} electric portable double hotplate cast iron countertop`,
    { perch: true },
  ),
  kt_hob_camping_gas_2: kdef(
    CAT,
    'Table-top gas stove, 2 burners (camping)',
    0.62,
    0.34,
    0.17,
    camping,
    `${W} gas portable camping table top countertop two burner`,
    { perch: true },
  ),
};
