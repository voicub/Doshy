// Shared builders for the 3D printer library (catalog-items-printers-*.utils.ts).
// w, d, h come from the parts (recentred on the footprint), so a design tweak can never desync the size from the drawing.
import type { Def, Part } from './catalog.utils';
import { bounds } from './part-kit.utils';
import { b, cy, turned, BLACK_METAL, PLASTIC, STEEL, type Opt } from './parts-kit.utils';

export const BLACK = '#1c1d20';
export const DARK = '#2a2c30';
export const MOTOR = '#2e3035';
export const GREY = '#8c9096';
export const SILVER = '#b8bcc2';
export const BRASS = '#c9a24a';
export const ORANGE = '#f26a1f';
export const LED = '#7ad1ff'; // glow parts: the linked entity tints them (status, progress, power)
export const SCREEN = '#14171d';
export const LIGHT = '#f2f1ee';

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** A printer-library Def: Office, freely placeable (perch), sized and centred from its parts. */
export function mkPrinter(label: string, tags: string, parts: Part[], o: Partial<Def> = {}): Def {
  const bb = bounds(parts.filter((p) => !p.detail));
  const cx = (bb.x0 + bb.x1) / 2;
  const cz = (bb.z0 + bb.z1) / 2;
  return {
    label,
    brand: 'Generic',
    cat: 'Office',
    perch: true,
    tags,
    w: r3(bb.x1 - bb.x0),
    d: r3(bb.z1 - bb.z0),
    h: r3(bb.y1),
    parts: parts.map((p) => ({ ...p, p: [r3(p.p[0] - cx), p.p[1], r3(p.p[2] - cz)] })),
    ...o,
  };
}

/** Aluminium extrusion or machined plate, powder-coated or anodised in `c`. */
export const alu = (
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  c = DARK,
  o?: Opt,
): Part => b(x, y, z, sx, sy, sz, c, { ...BLACK_METAL, bevel: 0.002, ...o });

/** Plastic housing. */
export const pl = (
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  c = DARK,
  o?: Opt,
): Part => b(x, y, z, sx, sy, sz, c, { ...PLASTIC, ...o });

/** A thin round rod from point `a` to point `e` (belts, delta arms, carbon rods): the cylinder is tilted to the direction. */
export function rod(
  a: [number, number, number],
  e: [number, number, number],
  dia: number,
  c: string,
  o?: Opt,
): Part {
  const [dx, dy, dz] = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
  const len = Math.hypot(dx, dy, dz);
  return cy((a[0] + e[0]) / 2, (a[1] + e[1]) / 2, (a[2] + e[2]) / 2, dia, len, c, {
    r: [Math.atan2(dz, dy), 0, -Math.asin(dx / len)],
    ...o,
  });
}

/** Two crossed fan blades turning about the axis they face along (they turn while the linked printer is active). */
export const blades = (
  x: number,
  y: number,
  z: number,
  len: number,
  axis: 'y' | 'z' = 'z',
  rpm = 900,
): Part[] => {
  const spin = { axis, rpm };
  const o: Opt = { detail: 2, spin, bevel: 0 };
  return axis === 'z'
    ? [b(x, y, z, len, 0.003, 0.002, BLACK, o), b(x, y, z, 0.003, len, 0.002, BLACK, o)]
    : [b(x, y, z, len, 0.002, 0.003, BLACK, o), b(x, y, z, 0.003, 0.002, len, BLACK, o)];
};

/**
 * Open-frame FDM toolhead hanging from a carriage plate at (x, y, z): motor on top, heatsink, heater block, brass nozzle and a part-cooling fan on the front.
 * The nozzle tip is 0.062 m below y.
 */
export function head(x: number, y: number, z: number, shroud = DARK): Part[] {
  return [
    pl(x, y, z - 0.01, 0.05, 0.075, 0.012),
    b(x, y + 0.045, z - 0.004, 0.042, 0.042, 0.036, MOTOR, BLACK_METAL),
    pl(x, y - 0.022, z + 0.026, 0.042, 0.034, 0.024, shroud),
    cy(x, y - 0.02, z + 0.004, 0.02, 0.03, SILVER, { ...STEEL, detail: 1 }),
    b(x, y - 0.044, z + 0.004, 0.018, 0.012, 0.016, SILVER, { ...STEEL, detail: 2 }),
    turned(
      x,
      y - 0.062,
      z + 0.004,
      [
        [0.0015, 0],
        [0.004, 0.009],
      ],
      BRASS,
      { ...STEEL, detail: 2 },
    ),
    ...blades(x, y - 0.022, z + 0.039, 0.03),
  ];
}

/** Z lead screw: a thin steel rod (a small detail, never part of the silhouette). */
export const leadScrew = (x: number, y: number, z: number, len: number): Part =>
  cy(x, y, z, 0.008, len, SILVER, { ...STEEL, detail: 1 });

/** Small status panel on a front face at depth `z`: a lit screen (and optionally a knob) the linked entity tints. */
export const screen = (x: number, y: number, z: number, w: number, h: number): Part =>
  b(x, y, z, w, h, 0.003, SCREEN, { glow: true, bevel: 0 });

/** Round knob on a front face (axis z). */
export const dial = (x: number, y: number, z: number, dia: number, c = SILVER): Part =>
  cy(x, y, z, dia, 0.014, c, { ...STEEL, r: [Math.PI / 2, 0, 0], detail: 2 });

/** A status LED strip on a front face. */
export const strip = (x: number, y: number, z: number, len: number): Part =>
  b(x, y, z, len, 0.004, 0.003, LED, { glow: true, bevel: 0 });
