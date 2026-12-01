// Enclosed CoreXY printers: a Voron-style 2020 frame cube with panels (350 and 250 bed) and the Bambu-style consumer cubes (X1C, P1S).
import type { Def, Part } from './catalog.utils';
import { b, cy, STEEL, PLASTIC } from './parts-kit.utils';
import {
  BLACK,
  DARK,
  LED,
  LIGHT,
  SILVER,
  alu,
  blades,
  dial,
  head,
  leadScrew,
  mkPrinter,
  pl,
  screen,
  strip,
} from './catalog-items-printers-kit.utils';

const HALF_PI = Math.PI / 2;
const GLASS = '#8f99a3';
const HEAT = '#ff8a5c';

/** Voron-style cube: black frame, smoked acrylic doors and sides, top lid, bed on Z lead screws, toolhead on a CoreXY gantry. B = bed edge in m. */
function voron(B: number): Part[] {
  const W = B + 0.23;
  const D = W + 0.02;
  const H = 0.45 + B * 0.55;
  const hw = W / 2;
  const hd = D / 2;
  const bedTop = H - 0.2;
  const mid = (H + 0.05) / 2;
  const pane = H - 0.1;
  return [
    pl(0, 0.02, 0, W, 0.04, D, BLACK), // electronics base
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) =>
        alu(sx * (hw - 0.01), mid, sz * (hd - 0.01), 0.02, H - 0.04, 0.02, BLACK),
      ),
    ),
    ...[0.05, H - 0.01].flatMap((y) => [
      alu(0, y, hd - 0.01, W, 0.02, 0.02, BLACK),
      alu(0, y, -hd + 0.01, W, 0.02, 0.02, BLACK),
      alu(hw - 0.01, y, 0, 0.02, 0.02, D - 0.04, BLACK),
      alu(-hw + 0.01, y, 0, 0.02, 0.02, D - 0.04, BLACK),
    ]),
    // panels: smoked acrylic sides, two front doors with bar handles, solid back, top lid
    b(hw - 0.003, mid, 0, 0.004, pane, D - 0.04, GLASS, { glass: true }),
    b(-hw + 0.003, mid, 0, 0.004, pane, D - 0.04, GLASS, { glass: true }),
    b(0, mid, -hd + 0.003, W - 0.04, pane, 0.004, '#202225', PLASTIC),
    b(-W / 4, mid, hd - 0.003, W / 2 - 0.03, pane, 0.004, GLASS, { glass: true }),
    b(W / 4, mid, hd - 0.003, W / 2 - 0.03, pane, 0.004, GLASS, { glass: true }),
    ...[-0.02, 0.02].map((x) =>
      alu(x, mid, hd + 0.01, 0.012, 0.14, 0.012, SILVER, { ...STEEL, detail: 2 }),
    ),
    b(0, H + 0.003, 0, W, 0.006, D, '#202225', PLASTIC),
    pl(0, H + 0.016, -hd + 0.08, 0.12, 0.02, 0.12, DARK), // exhaust fan and filter
    ...blades(0, H + 0.027, -hd + 0.08, 0.1, 'y'),
    // bed on three lead screws
    ...[-1, 1].map((sx) => leadScrew(sx * (B / 2 + 0.035), mid, -hd + 0.07, pane)),
    leadScrew(0, mid, hd - 0.07, pane),
    alu(0, bedTop - 0.03, 0, B + 0.03, 0.012, B + 0.03, SILVER, STEEL),
    b(0, bedTop - 0.0135, 0, B, 0.012, B, '#1b1c1f', PLASTIC),
    b(0, bedTop - 0.005, 0, B - 0.004, 0.005, B - 0.004, '#33343a', { tex: 'rubber', bevel: 0 }),
    b(0, bedTop - 0.0135, B / 2 + 0.001, B * 0.6, 0.003, 0.002, HEAT, { glow: true }),
    // CoreXY gantry: two Y rails, the X rail, the toolhead with its red Stealthburner-style shroud
    ...[-1, 1].map((sx) =>
      cy(sx * (B / 2 + 0.06), H - 0.1, 0, 0.012, B + 0.1, SILVER, {
        ...STEEL,
        r: [HALF_PI, 0, 0],
        detail: 1,
      }),
    ),
    cy(0, H - 0.11, -0.025, 0.012, B + 0.14, SILVER, { ...STEEL, r: [0, 0, HALF_PI], detail: 1 }),
    alu(-B / 2 - 0.07, H - 0.1, 0, 0.03, 0.03, 0.03, DARK),
    alu(B / 2 + 0.07, H - 0.1, 0, 0.03, 0.03, 0.03, DARK),
    ...head(0.04, H - 0.14, 0, '#c0392b'),
    b(0.04, H - 0.17, 0.045, 0.02, 0.004, 0.003, LED, { glow: true }),
    strip(0, H - 0.012, hd - 0.04, W - 0.1), // chamber lights
    // front panel of the base: mini LCD, knob, status strip
    screen(hw * 0.45, 0.02, hd + 0.0015, 0.07, 0.025),
    dial(hw * 0.45 + 0.055, 0.02, hd + 0.007, 0.02),
    b(-hw * 0.45, 0.02, hd + 0.0015, 0.08, 0.004, 0.003, LED, { glow: true }),
  ];
}

/** Bambu-style consumer cube: dark base with a touch screen, smoked glass door, lid, 256 mm bed. `glassTop` = the X1C glass lid, `glassSides` = see-through side panels. */
function bambu(glassTop: boolean, glassSides: boolean): Part[] {
  const sideC = glassSides ? '#7d8791' : '#2f3136';
  return [
    pl(0, 0.045, 0, 0.389, 0.09, 0.389, '#25272b'),
    ...[-1, 1].flatMap((sx) => [
      b(sx * 0.185, 0.275, -0.185, 0.02, 0.37, 0.02, '#2b2d31', PLASTIC),
      b(sx * 0.185, 0.275, 0.185, 0.02, 0.37, 0.02, '#2b2d31', PLASTIC),
      b(sx * 0.19, 0.275, 0, 0.006, 0.35, 0.36, sideC, glassSides ? { glass: true } : PLASTIC),
    ]),
    b(0, 0.275, -0.19, 0.36, 0.35, 0.006, '#1f2023', PLASTIC),
    b(0, 0.275, 0.19, 0.36, 0.35, 0.006, '#6e7680', { glass: true }), // door
    alu(0, 0.425, 0.2, 0.2, 0.012, 0.012, SILVER, { ...STEEL, detail: 2 }),
    b(0, 0.455, 0, 0.389, 0.01, 0.389, '#25272b', PLASTIC), // lid rim
    ...(glassTop ? [b(0, 0.461, 0, 0.34, 0.004, 0.34, '#7d8791', { glass: true })] : []),
    // bed, Z arm and rails, carbon rods, toolhead
    b(0, 0.16, 0, 0.256, 0.012, 0.256, '#1b1c1f', PLASTIC),
    b(0, 0.1685, 0, 0.25, 0.004, 0.25, '#33343a', { tex: 'rubber', bevel: 0 }),
    b(0, 0.15, -0.14, 0.2, 0.05, 0.04, DARK, PLASTIC),
    ...[-1, 1].flatMap((sx) => [
      leadScrew(sx * 0.13, 0.27, -0.165, 0.3),
      cy(sx * 0.17, 0.33, 0, 0.01, 0.34, SILVER, { ...STEEL, r: [HALF_PI, 0, 0], detail: 1 }),
    ]),
    cy(0, 0.31, -0.02, 0.01, 0.34, SILVER, { ...STEEL, r: [0, 0, HALF_PI], detail: 1 }),
    ...head(0.03, 0.275, 0.02, '#303338'),
    b(0, 0.158, 0.1285, 0.2, 0.004, 0.002, HEAT, { glow: true }),
    b(0, 0.44, 0.17, 0.3, 0.004, 0.01, LIGHT, { glow: true }), // chamber light
    // touch screen and status strip on the base, exhaust fan on the back
    screen(0.1, 0.05, 0.196, 0.075, 0.05),
    strip(-0.1, 0.065, 0.196, 0.07),
    pl(0, 0.4, -0.195, 0.07, 0.07, 0.01, '#25272b'),
    ...blades(0, 0.4, -0.2, 0.06),
  ];
}

const tags = 'enclosed corexy 3d printer fdm filament';

export const COREXY: Record<string, Def> = {
  it_printer_corexy_voron_350: mkPrinter(
    'Enclosed CoreXY 3D printer, 350 x 350 bed, frame cube',
    `${tags} voron 2.4 350 large cube`,
    voron(0.35),
  ),
  it_printer_corexy_voron_250: mkPrinter(
    'Enclosed CoreXY 3D printer, 250 x 250 bed, frame cube',
    `${tags} voron 2.4 250 cube`,
    voron(0.25),
  ),
  it_printer_corexy_x1c: mkPrinter(
    'Enclosed CoreXY 3D printer, glass lid, touch screen, 256 x 256 bed',
    `${tags} bambu x1c x1 carbon consumer`,
    bambu(true, true),
  ),
  it_printer_corexy_p1s: mkPrinter(
    'Enclosed CoreXY 3D printer, solid lid, 256 x 256 bed',
    `${tags} bambu p1s p1p consumer`,
    bambu(false, false),
  ),
};
