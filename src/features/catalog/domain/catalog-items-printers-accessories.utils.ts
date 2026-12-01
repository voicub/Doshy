// Printer accessories: multi-spool feeder (AMS style), roller spool holder and a heated filament dry box.
import type { Def, Part } from './catalog.utils';
import { b, cy, PLASTIC } from './parts-kit.utils';
import { DARK, ORANGE, mkPrinter, pl, screen, strip } from './catalog-items-printers-kit.utils';
import { SPOOL_D, spool } from './catalog-items-printers-spools.utils';

const WHITE = '#e9e8e4';
const SMOKE = '#4a5058';
const HALF_PI = Math.PI / 2;

/** Four spools standing side on in a smoked case, one status light per slot; it sits on a printer lid or a shelf. */
function ams(): Part[] {
  const slots: [number, string, string][] = [
    [-0.1275, '#ecebe8', '#26282b'],
    [-0.0425, '#1c1d20', '#dfe0e2'],
    [0.0425, '#e8761f', '#26282b'],
    [0.1275, '#2c5fa8', '#26282b'],
  ];
  return [
    pl(0, 0.03, 0, 0.35, 0.06, 0.27, '#3d4046'),
    ...slots.flatMap(([x, c, flange]) => [
      ...spool(x, 0.06 + SPOOL_D / 2, 0, c, { axis: 'x', flange, spin: true }),
      b(x, 0.03, 0.1355, 0.03, 0.004, 0.003, '#7ad1ff', { glow: true, bevel: 0 }),
    ]),
    b(0, 0.1625, 0, 0.35, 0.205, 0.27, SMOKE, { glass: true }),
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) => pl(sx * 0.173, 0.1625, sz * 0.133, 0.008, 0.205, 0.008, '#3d4046')),
    ),
    pl(0, 0.2625, 0.133, 0.35, 0.005, 0.008, '#3d4046'),
    pl(0, 0.2625, -0.133, 0.35, 0.005, 0.008, '#3d4046'),
  ];
}

/** A cradle of two rollers: the spool turns freely as the printer pulls filament. */
function holder(): Part[] {
  return [
    pl(0, 0.006, 0, 0.11, 0.012, 0.26, '#25272b'),
    ...[-1, 1].flatMap((s) => [
      pl(s * 0.05, 0.04, 0, 0.008, 0.056, 0.2, '#25272b'),
      cy(0, 0.027, s * 0.065, 0.03, 0.088, ORANGE, { ...PLASTIC, r: [0, 0, HALF_PI] }),
    ]),
    ...spool(0, 0.027 + 0.095, 0, '#ecebe8', { axis: 'x' }),
  ];
}

/** Heated dry box: a spool lying on the heater plate under a clear lid, display and light strip on the front. */
function dryBox(): Part[] {
  return [
    pl(0, 0.02, 0, 0.29, 0.04, 0.29, WHITE),
    b(0, 0.085, 0, 0.29, 0.09, 0.29, '#aeb7be', { glass: true }),
    pl(0, 0.043, 0, 0.292, 0.006, 0.292, DARK),
    ...spool(0, 0.076, 0, '#e8761f', { axis: 'y' }),
    cy(0, 0.116, 0, 0.032, 0.012, DARK, { ...PLASTIC, detail: 2 }),
    screen(0.09, 0.02, 0.1465, 0.07, 0.022),
    strip(-0.08, 0.02, 0.1465, 0.08),
  ];
}

export const ACCESSORIES: Record<string, Def> = {
  it_printer_ams: mkPrinter(
    'Multi-spool filament feeder, 4 spools, smoked case',
    'ams bambu multi colour filament feeder spool changer 4 spool box',
    ams(),
  ),
  it_printer_spool_holder: mkPrinter(
    'Spool holder, roller cradle with a spool',
    'filament spool holder rollers stand cradle rack 3d print',
    holder(),
  ),
  it_printer_dry_box: mkPrinter(
    'Filament dry box, heated, with a spool',
    'filament dryer dry box dehydrator sunlu eibos humidity spool drybox',
    dryBox(),
  ),
};
