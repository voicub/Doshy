import type { Def, Part } from './catalog.utils';
import { b, cy, STEEL, sp, BLACK, GLASS, CHROME, type Opt } from './catalog-appliances-parts.utils';
import { BLACK_METAL, CHROME as POLISHED } from './parts-kit.utils';

// Shared pieces of the standalone kitchen library (sinks, hobs, ovens, hoods, ranges). A hob surface is built with y = 0 at the glass or plate top, so the
// same burners and zones sit on a hob item (lifted by its plate) and on a range cooker (lifted by its body).
export type Zone = [x: number, z: number, dia: number];

export const CAST = '#25272a'; // cast-iron grates and hotplates
export const BRASS = '#b08d57';
const RING = '#5b6068'; // printed ring of an induction zone
const FLAME = '#8fd0ff'; // glow parts are recoloured at run time; these are the idle tints
const HEAT = '#e0553a';
const INDUCT = '#7ad1ff';

export const kdef = (
  cat: Def['cat'],
  label: string,
  w: number,
  d: number,
  h: number,
  parts: Part[],
  tags: string,
  more?: Partial<Def>,
): Def => ({ label, brand: 'Generic', cat, w, d, h, parts, tags, ...more });

export const liftParts = (parts: Part[], dy: number): Part[] =>
  parts.map((p) => ({ ...p, p: [p.p[0], p.p[1] + dy, p.p[2]] }));

/** Knob facing front on a fascia (centred on z, 2 cm deep). */
export const kn = (x: number, y: number, z: number, dia = 0.04, c = BLACK) =>
  cy(x, y, z, dia, 0.02, c, { r: [Math.PI / 2, 0, 0] });

/** Cast-iron pan support: a square frame of side `g` with a cross, on four feet. */
const grate = (x: number, z: number, g: number): Part[] => {
  const t = 0.012;
  const y = 0.03;
  return [
    ...[-1, 1].flatMap((s) => [
      b(x, y, z + (s * g) / 2, g, 0.014, t, CAST, { detail: 1 }),
      b(x + (s * g) / 2, y, z, t, 0.014, g, CAST, { detail: 1 }),
      ...[-1, 1].map((q) =>
        cy(x + (s * g) / 2, 0.0115, z + (q * g) / 2, 0.016, 0.023, CAST, { detail: 1 }),
      ),
    ]),
    b(x, y, z, g, 0.014, t, CAST),
    b(x, y, z, t, 0.014, g, CAST),
  ];
};

/** Gas burners with their pan supports; the `wok` zone gets a double flame ring. The flame discs glow with the linked entity. */
export const gasSurface = (zones: Zone[], wok = -1): Part[] =>
  zones.flatMap(([x, z, dia], i) => {
    const big = i === wok;
    const d = big ? dia * 0.7 : dia;
    return [
      ...(big
        ? [
            cy(x, 0.003, z, dia * 1.3, 0.006, STEEL),
            cy(x, 0.0065, z, dia * 1.15, 0.002, FLAME, { glow: true }),
          ]
        : []),
      cy(x, 0.004, z, d, 0.008, STEEL),
      cy(x, 0.012, z, d * 0.6, 0.008, '#2a2c30'),
      cy(x, 0.0165, z, d * 0.36, 0.002, FLAME, { glow: true }),
      ...grate(x, z, big ? dia * 1.5 : Math.max(dia * 1.9, 0.17)),
    ];
  });

/** Radiant ceramic zones: a dark ring, glass inside and a red disc that glows while the zone is on. */
export const radiantSurface = (zones: Zone[]): Part[] =>
  zones.flatMap(([x, z, dia]) => [
    cy(x, 0.001, z, dia, 0.002, '#4a2a2a'),
    cy(x, 0.0011, z, dia - 0.016, 0.0022, GLASS),
    cy(x, 0.0025, z, dia - 0.03, 0.001, HEAT, { glow: true }),
  ]);

/** Round induction zones: a printed ring and a small light that glows while the zone is on. */
export const inductionSurface = (zones: Zone[]): Part[] =>
  zones.flatMap(([x, z, dia]) => [
    cy(x, 0.0005, z, dia, 0.001, RING),
    cy(x, 0.0008, z, dia - 0.01, 0.0016, GLASS),
    cy(x, 0.0018, z, dia * 0.3, 0.001, INDUCT, { glow: true }),
  ]);

/** A rectangular (flex / bridge) induction zone. */
export const rectZone = (x: number, z: number, w: number, d: number): Part[] => [
  b(x, 0.0005, z, w, 0.001, d, RING),
  b(x, 0.0008, z, w - 0.01, 0.0016, d - 0.01, GLASS),
  b(x, 0.0018, z, w * 0.35, 0.001, d * 0.1, INDUCT, { glow: true }),
];

/** Touch slider strip with five light segments. */
export const slider = (x: number, z: number, w: number): Part[] => [
  b(x, 0.0007, z, w, 0.0014, 0.024, '#2c3038'),
  ...[-2, -1, 0, 1, 2].map((i) =>
    b(x + i * w * 0.2, 0.0016, z, 0.02, 0.001, 0.008, INDUCT, { glow: true }),
  ),
];

/** Rotary knob standing on a hob top, with a pointer line. */
export const topKnob = (x: number, z: number): Part[] => [
  cy(x, 0.012, z, 0.04, 0.024, '#2a2c30'),
  b(x, 0.0245, z - 0.009, 0.004, 0.002, 0.014, CHROME, { detail: 2 }),
];

export type TapStyle = 'mixer' | 'gooseneck' | 'pullout' | 'bridge';

/** A tap standing on a surface at height `y0`; the spout points to the front (+z). `black` gives the powder-coated look. */
export function tap(x: number, y0: number, z: number, style: TapStyle, black = false): Part[] {
  const c = black ? '#1c1d20' : CHROME;
  const o: Opt = black ? BLACK_METAL : POLISHED;
  const base = cy(x, y0 + 0.01, z, 0.055, 0.02, c, o);
  const lever = (lx: number, ly: number) => b(x + lx, y0 + ly, z, 0.07, 0.014, 0.016, c, o);
  const tip = (ty: number, tz: number) => cy(x, y0 + ty, z + tz, 0.028, 0.04, '#8d9299', o);
  if (style === 'gooseneck')
    return [
      base,
      cy(x, y0 + 0.15, z, 0.03, 0.26, c, o),
      b(x, y0 + 0.285, z + 0.08, 0.024, 0.024, 0.17, c, o),
      sp(x, y0 + 0.285, z, 0.034, c, o),
      tip(0.26, 0.155),
      lever(0.04, 0.07),
    ];
  if (style === 'pullout')
    return [
      base,
      cy(x, y0 + 0.12, z, 0.036, 0.22, c, o),
      b(x, y0 + 0.235, z + 0.07, 0.03, 0.03, 0.16, c, o),
      cy(x, y0 + 0.19, z + 0.145, 0.034, 0.1, '#1c1d20', BLACK_METAL), // the spray head docked in the spout
      cy(x, y0 + 0.24, z + 0.145, 0.04, 0.012, c, o),
      lever(0.04, 0.17),
    ];
  if (style === 'bridge')
    return [
      ...[-1, 1].flatMap((s) => [
        cy(x + s * 0.075, y0 + 0.07, z, 0.03, 0.14, c, o),
        cy(x + s * 0.075, y0 + 0.155, z, 0.05, 0.02, '#cfd3d8', o), // cross head
      ]),
      b(x, y0 + 0.13, z, 0.17, 0.02, 0.02, c, o),
      cy(x, y0 + 0.17, z, 0.03, 0.08, c, o),
      b(x, y0 + 0.215, z + 0.07, 0.026, 0.026, 0.15, c, o),
      tip(0.19, 0.14),
    ];
  return [
    base,
    cy(x, y0 + 0.085, z, 0.035, 0.15, c, o),
    b(x, y0 + 0.17, z + 0.075, 0.026, 0.026, 0.16, c, o),
    tip(0.15, 0.15),
    lever(0.04, 0.165),
  ];
}
