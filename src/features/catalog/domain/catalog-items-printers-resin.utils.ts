// MSLA resin printers (base with screen, Z tower, build plate over a resin vat, translucent orange hood) and a wash and cure station.
import type { Def, Part } from './catalog.utils';
import { b, cy, sp, STEEL, PLASTIC } from './parts-kit.utils';
import {
  BLACK,
  GREY,
  LED,
  SILVER,
  alu,
  dial,
  leadScrew,
  mkPrinter,
  pl,
  screen,
} from './catalog-items-printers-kit.utils';

const HOOD = '#ff8a2b';
const UV = '#c9a6ff';
const WHITE = '#e9e8e4';

type Size = { bw: number; bd: number; bh: number; hood: number; base: string; resin: string };

function resin({ bw, bd, bh, hood, base, resin: resinC }: Size): Part[] {
  const vw = bw * 0.8;
  const vd = bd * 0.62;
  const vz = bd * 0.05;
  const wall = '#6a6f77';
  const pz = bd * 0.1;
  return [
    pl(0, bh / 2, 0, bw, bh, bd, base),
    b(0, bh + 0.0015, vz, vw + 0.02, 0.003, vd + 0.02, UV, { glow: true, bevel: 0 }), // UV light around the vat
    // vat: four walls and the resin in it
    b(0, bh + 0.02, vz + vd / 2 - 0.003, vw, 0.04, 0.006, wall, STEEL),
    b(0, bh + 0.02, vz - vd / 2 + 0.003, vw, 0.04, 0.006, wall, STEEL),
    b(vw / 2 - 0.003, bh + 0.02, vz, 0.006, 0.04, vd - 0.012, wall, STEEL),
    b(-vw / 2 + 0.003, bh + 0.02, vz, 0.006, 0.04, vd - 0.012, wall, STEEL),
    b(0, bh + 0.017, vz, vw - 0.012, 0.034, vd - 0.012, resinC, { rough: 0.15, bevel: 0 }),
    // Z tower, arm and build plate hanging over the vat
    alu(0, bh + hood * 0.45, -bd / 2 + 0.03, bw * 0.4, hood * 0.9, 0.03, GREY, STEEL),
    leadScrew(0, bh + hood * 0.42, -bd / 2 + 0.058, hood * 0.8),
    alu(0, bh + 0.078, -bd * 0.2, 0.05, 0.025, bd * 0.5, GREY, STEEL),
    alu(0, bh + 0.055, pz, bw * 0.58, 0.012, bd * 0.4, SILVER, STEEL),
    sp(0, bh + 0.055, pz + bd * 0.2 + 0.006, 0.016, BLACK, { ...PLASTIC, detail: 2 }),
    cy(0.02, bh + 0.036, pz, 0.03, 0.026, '#9ea9a2', { detail: 2, rough: 0.3 }), // a print hanging on the plate
    // hood, screen and status light
    b(0, bh + hood / 2, 0, bw * 0.98, hood, bd * 0.98, HOOD, { glass: true }),
    screen(bw * 0.25, bh * 0.55, bd / 2 + 0.0015, 0.07, 0.045),
    b(-bw * 0.25, bh * 0.55, bd / 2 + 0.0015, 0.06, 0.004, 0.003, LED, { glow: true }),
    dial(0, bh * 0.55, bd / 2 + 0.007, 0.022, SILVER),
  ];
}

function washCure(): Part[] {
  const spin = { axis: 'y' as const, rpm: 6 };
  return [
    pl(0, 0.05, 0, 0.27, 0.1, 0.27, WHITE),
    cy(0, 0.15, 0, 0.25, 0.1, WHITE, PLASTIC), // chamber ring
    cy(0, 0.235, 0, 0.25, 0.07, HOOD, { glass: true }), // lid
    cy(0, 0.205, 0, 0.2, 0.006, BLACK, PLASTIC), // turntable
    b(0, 0.21, 0, 0.18, 0.004, 0.012, SILVER, { ...STEEL, spin, detail: 1 }),
    b(0, 0.21, 0, 0.012, 0.004, 0.18, SILVER, { ...STEEL, spin, detail: 1 }),
    cy(0, 0.268, 0, 0.2, 0.004, UV, { glow: true, bevel: 0 }), // UV lamp under the lid
    cy(0, 0.2715, 0, 0.04, 0.007, BLACK, { ...PLASTIC, detail: 2 }),
    screen(0.06, 0.05, 0.1365, 0.08, 0.04),
    dial(-0.07, 0.05, 0.142, 0.03, '#2b2d31'),
    b(-0.07, 0.03, 0.1365, 0.06, 0.004, 0.003, LED, { glow: true }),
  ];
}

const tags = 'resin msla sla lcd printer miniature 3d printer uv';

export const RESIN: Record<string, Def> = {
  it_printer_resin_mars: mkPrinter(
    'Resin 3D printer, orange hood, 143 x 89 plate',
    `${tags} mars elegoo anycubic photon small`,
    resin({ bw: 0.23, bd: 0.23, bh: 0.12, hood: 0.3, base: '#2a2c30', resin: '#8fa08b' }),
  ),
  it_printer_resin_saturn: mkPrinter(
    'Resin 3D printer, orange hood, 192 x 120 plate',
    `${tags} saturn elegoo 8k mono`,
    resin({ bw: 0.29, bd: 0.28, bh: 0.14, hood: 0.33, base: '#2a2c30', resin: '#9ba3a9' }),
  ),
  it_printer_resin_large: mkPrinter(
    'Resin 3D printer, large, orange hood, 300 x 165 plate',
    `${tags} large format jupiter saturn big`,
    resin({ bw: 0.4, bd: 0.38, bh: 0.17, hood: 0.43, base: '#3a3d42', resin: '#7e8a7a' }),
  ),
  it_printer_wash_cure: mkPrinter(
    'Resin wash and cure station, round, orange lid',
    `${tags} wash cure post processing curing station uv`,
    washCure(),
  ),
};
