// Prusa-style open-frame bed-slingers: black steel frame, orange printed parts, textured spring-steel sheet, LCD with a knob.
import type { Def, Part } from './catalog.utils';
import { b, cy, STEEL, BLACK_METAL, PLASTIC } from './parts-kit.utils';
import {
  BLACK,
  GREY,
  ORANGE,
  SILVER,
  alu,
  dial,
  head,
  leadScrew,
  mkPrinter,
  pl,
  screen,
} from './catalog-items-printers-kit.utils';
import { spool } from './catalog-items-printers-spools.utils';

type Size = { uw: number; ph: number; bw: number; bd: number; baseD: number; spoolC: string };

const HALF_PI = Math.PI / 2;

function prusa({ uw, ph, bw, bd, baseD, spoolC }: Size): Part[] {
  const front = baseD - 0.2;
  const zBase = (baseD - 0.4) / 2;
  const sides = [-1, 1];
  return [
    alu(0, 0.02, zBase, uw * 2 - 0.03, 0.04, baseD, BLACK),
    ...sides.flatMap((s) => [
      alu(s * uw, ph / 2, -0.16, 0.03, ph, 0.06, BLACK), // steel uprights
      pl(s * uw, ph + 0.015, -0.16, 0.06, 0.03, 0.07, ORANGE),
      pl(s * (uw - 0.01), 0.14, -0.1, 0.05, 0.09, 0.04, ORANGE), // X ends
      leadScrew(s * (uw - 0.03), ph / 2 + 0.03, -0.135, ph - 0.04),
    ]),
    cy(0, 0.12, -0.085, 0.01, uw * 2 - 0.03, SILVER, { ...STEEL, r: [0, 0, HALF_PI], detail: 1 }),
    cy(0, 0.16, -0.085, 0.01, uw * 2 - 0.03, SILVER, { ...STEEL, r: [0, 0, HALF_PI], detail: 1 }),
    ...head(0, 0.14, -0.06, ORANGE),
    pl(0, 0.19, -0.06, 0.05, 0.03, 0.05, ORANGE),
    // bed: carriage, heated bed, textured sheet
    alu(0, 0.045, 0.03, bw, 0.006, bd + 0.02, BLACK),
    pl(0, 0.04, 0.03, 0.05, 0.02, 0.05, ORANGE),
    b(0, 0.0535, 0.03, bw, 0.01, bd, '#1c1d20', PLASTIC),
    b(0, 0.0605, 0.03, bw, 0.004, bd, '#33343a', { tex: 'rubber', rough: 0.8, bevel: 0 }),
    b(0, 0.053, 0.03 + bd / 2 + 0.001, bw * 0.7, 0.003, 0.002, '#ff8a5c', { glow: true }),
    // LCD and knob on the front of the base
    pl(uw * 0.62, 0.07, front - 0.025, 0.1, 0.06, 0.05, '#25272b'),
    screen(uw * 0.55, 0.072, front + 0.0015, 0.055, 0.035),
    dial(uw * 0.62 + 0.04, 0.072, front + 0.007, 0.025, ORANGE),
    // spool on an orange arm behind the frame
    alu(0, ph - 0.015, -0.16, uw * 2 - 0.03, 0.03, 0.06, BLACK),
    pl(0, ph + 0.03, -0.17, 0.04, 0.06, 0.02, ORANGE),
    cy(0, ph + 0.06, -0.24, 0.012, 0.14, GREY, { ...BLACK_METAL, r: [HALF_PI, 0, 0] }),
    ...spool(0, ph + 0.06, -0.265, spoolC, { spin: true }),
  ];
}

const tags = 'prusa fdm bed slinger open frame orange 3d printer filament';

export const PRUSA: Record<string, Def> = {
  it_printer_fdm_prusa_mk4: mkPrinter(
    'FDM 3D printer, open frame, orange and black, 250 x 210 bed',
    `${tags} mk4 mk3 i3`,
    prusa({ uw: 0.195, ph: 0.4, bw: 0.25, bd: 0.21, baseD: 0.44, spoolC: '#e8761f' }),
  ),
  it_printer_fdm_prusa_mini: mkPrinter(
    'FDM 3D printer, compact open frame, 180 x 180 bed',
    `${tags} mini small compact`,
    prusa({ uw: 0.15, ph: 0.33, bw: 0.18, bd: 0.18, baseD: 0.36, spoolC: '#2c5fa8' }),
  ),
};
