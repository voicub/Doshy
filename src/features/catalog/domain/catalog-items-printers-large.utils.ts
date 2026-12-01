// Big machines: a tool changer with parked heads, a large-format gantry printer and a delta.
import type { Def, Part } from './catalog.utils';
import { b, cy, turned, STEEL, PLASTIC } from './parts-kit.utils';
import {
  BLACK,
  BRASS,
  DARK,
  GREY,
  LED,
  ORANGE,
  SILVER,
  alu,
  dial,
  head,
  leadScrew,
  mkPrinter,
  pl,
  rod,
  screen,
} from './catalog-items-printers-kit.utils';

const HALF_PI = Math.PI / 2;
const HEAT = '#ff8a5c';
const xRod = (y: number, z: number, len: number): Part =>
  cy(0, y, z, 0.01, len, SILVER, { ...STEEL, r: [0, 0, HALF_PI], detail: 1 });

/** Prusa XL style: steel frame, bed on Z lifts, one head working and four parked in docks at the back. */
function toolChanger(): Part[] {
  const sides = [-1, 1];
  return [
    alu(0, 0.025, 0, 0.62, 0.05, 0.56, BLACK),
    ...sides.flatMap((s) => [
      alu(s * 0.31, 0.35, -0.2, 0.04, 0.7, 0.06, BLACK),
      pl(s * 0.31, 0.715, -0.2, 0.06, 0.03, 0.07, ORANGE),
      pl(s * 0.295, 0.14, -0.13, 0.06, 0.1, 0.06, ORANGE),
      leadScrew(s * 0.265, 0.35, -0.17, 0.62),
    ]),
    alu(0, 0.685, -0.2, 0.58, 0.03, 0.06, BLACK),
    xRod(0.12, -0.12, 0.56),
    xRod(0.16, -0.12, 0.56),
    ...head(0.1, 0.14, -0.09, ORANGE),
    alu(0, 0.056, 0.08, 0.4, 0.008, 0.4, BLACK),
    b(0, 0.0665, 0.08, 0.36, 0.014, 0.36, BLACK, PLASTIC),
    b(0, 0.0755, 0.08, 0.36, 0.004, 0.36, '#33343a', { tex: 'rubber', bevel: 0 }),
    b(0, 0.066, 0.26, 0.3, 0.003, 0.002, HEAT, { glow: true }),
    // docks: four parked heads on a rail behind the frame, each with a status light
    alu(0, 0.1, -0.255, 0.56, 0.04, 0.02, BLACK),
    ...[-0.21, -0.07, 0.07, 0.21].flatMap((x) => [
      pl(x, 0.14, -0.225, 0.06, 0.1, 0.04, ORANGE),
      pl(x, 0.12, -0.195, 0.05, 0.04, 0.02, DARK),
      b(x, 0.192, -0.2, 0.02, 0.004, 0.003, LED, { glow: true }),
    ]),
    pl(0.2, 0.07, 0.255, 0.1, 0.06, 0.05, '#25272b'),
    screen(0.2, 0.072, 0.2815, 0.07, 0.04),
    dial(0.26, 0.072, 0.287, 0.022, ORANGE),
  ];
}

/** A large-format Cartesian: heavy portal on twin lead screws, 500 mm glass bed, control box at the front right. */
function largeFormat(): Part[] {
  const sides = [-1, 1];
  const f = (x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
    alu(x, y, z, sx, sy, sz, '#25272b');
  return [
    ...sides.map((s) => f(s * 0.3, 0.03, 0, 0.06, 0.06, 0.78)),
    f(0, 0.03, -0.3, 0.66, 0.06, 0.06),
    ...sides.flatMap((s) => [
      f(s * 0.3, 0.51, -0.3, 0.04, 0.9, 0.06),
      leadScrew(s * 0.255, 0.5, -0.24, 0.86),
      b(s * 0.255, 0.085, -0.27, 0.056, 0.05, 0.056, '#2e3035', { tex: 'metal', bevel: 0.002 }),
    ]),
    f(0, 0.94, -0.3, 0.56, 0.04, 0.06),
    f(0, 0.2, -0.26, 0.64, 0.04, 0.02),
    ...head(0.05, 0.2, -0.21),
    alu(0, 0.076, 0.05, 0.56, 0.012, 0.56, GREY, STEEL),
    b(0, 0.088, 0.05, 0.5, 0.012, 0.5, BLACK, PLASTIC),
    b(0, 0.0985, 0.05, 0.5, 0.009, 0.5, '#16181b', { rough: 0.08, bevel: 0 }),
    b(0, 0.088, 0.301, 0.4, 0.003, 0.002, HEAT, { glow: true }),
    pl(0.33, 0.1, 0.3, 0.1, 0.14, 0.2, '#25272b'),
    screen(0.33, 0.12, 0.4015, 0.07, 0.04),
    dial(0.33, 0.07, 0.408, 0.03),
  ];
}

/** Delta: three aluminium towers on a round base, carriages joined to one effector by pairs of arms, round heated bed. */
function delta(): Part[] {
  const R = 0.19;
  const towers = [0, 1, 2].map((i): [number, number] => {
    const a = Math.PI + (i * 2 * Math.PI) / 3; // one tower at the back, two at the front corners
    return [Math.sin(a), Math.cos(a)];
  });
  const arms = towers.flatMap(([ux, uz]) => {
    const [tx, tz] = [-uz, ux]; // sideways, to spread the two arms of a tower
    return [-1, 1].map((s) =>
      rod(
        [ux * (R - 0.03) + tx * s * 0.02, 0.3, uz * (R - 0.03) + tz * s * 0.02],
        [tx * s * 0.025, 0.155, tz * s * 0.025],
        0.006,
        SILVER,
        { ...STEEL, detail: 1 },
      ),
    );
  });
  return [
    cy(0, 0.03, 0, 0.42, 0.06, BLACK, PLASTIC),
    ...towers.flatMap(([ux, uz]) => [
      alu(ux * R, 0.36, uz * R, 0.03, 0.6, 0.03, DARK),
      pl(ux * R, 0.675, uz * R, 0.06, 0.03, 0.06, BLACK),
      pl(ux * (R - 0.03), 0.3, uz * (R - 0.03), 0.045, 0.05, 0.045, ORANGE),
    ]),
    ...arms,
    cy(0, 0.0675, 0, 0.25, 0.015, GREY, STEEL),
    cy(0, 0.079, 0, 0.25, 0.008, '#16181b', { rough: 0.08 }),
    cy(0, 0.155, 0, 0.07, 0.015, DARK, PLASTIC),
    cy(0, 0.133, 0, 0.02, 0.03, SILVER, { ...STEEL, detail: 1 }),
    turned(
      0,
      0.098,
      0,
      [
        [0.0015, 0],
        [0.004, 0.009],
      ],
      BRASS,
      { ...STEEL, detail: 2 },
    ),
    pl(0, 0.04, 0.2, 0.1, 0.05, 0.04, '#25272b'),
    screen(0, 0.045, 0.2215, 0.07, 0.03),
    b(0, 0.02, 0.2215, 0.07, 0.004, 0.003, LED, { glow: true }),
  ];
}

const tags = '3d printer fdm filament';

export const LARGE: Record<string, Def> = {
  it_printer_toolchanger: mkPrinter(
    'Tool-changer 3D printer, four parked heads, 360 x 360 bed',
    `${tags} tool changer multi tool xl prusa multicolour`,
    toolChanger(),
  ),
  it_printer_fdm_large: mkPrinter(
    'Large-format 3D printer, portal frame, 500 x 500 bed',
    `${tags} large format big cartesian gantry cr10 modix`,
    largeFormat(),
  ),
  it_printer_delta: mkPrinter(
    'Delta 3D printer, three towers, round 250 bed',
    `${tags} delta tower flsun kossel`,
    delta(),
  ),
};
