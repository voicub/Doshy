// Cartesian bed-slingers with a 235 x 235 bed (the Ender-3 family): aluminium extrusion frame, X gantry on a lead screw, bed that slides front to back.
import type { Def, Part } from './catalog.utils';
import { b, cy, GLOSS, STEEL, BLACK_METAL, PLASTIC } from './parts-kit.utils';
import {
  BLACK,
  DARK,
  GREY,
  MOTOR,
  alu,
  dial,
  head,
  leadScrew,
  mkPrinter,
  pl,
  screen,
} from './catalog-items-printers-kit.utils';
import { spool } from './catalog-items-printers-spools.utils';

type Spec = {
  frame: string;
  surface: string; // build plate colour
  glass?: true; // glossy glass bed
  knob: string;
  spoolC: string;
  v2?: true; // tool drawer in front, bigger screen
  pro?: true; // mains supply box at the back
  neo?: true; // auto-levelling probe on the head
};

const SPRING = '#e6c229';

function ender({ frame, surface, glass, knob, spoolC, v2, pro, neo }: Spec): Part[] {
  const f = (x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
    alu(x, y, z, sx, sy, sz, frame);
  const corners = [-0.1, 0.1].flatMap((x) => [-0.1, 0.1].map((z): [number, number] => [x, z]));
  return [
    f(0, 0.02, 0, 0.04, 0.04, 0.48), // Y rail
    f(0, 0.02, -0.12, 0.4, 0.04, 0.04), // rear cross base
    f(-0.2, 0.25, -0.12, 0.04, 0.42, 0.04), // uprights
    f(0.2, 0.25, -0.12, 0.04, 0.42, 0.04),
    f(0, 0.44, -0.12, 0.36, 0.04, 0.04), // top brace
    f(0, 0.14, -0.09, 0.36, 0.04, 0.02), // X gantry
    b(-0.155, 0.065, -0.095, 0.042, 0.05, 0.042, MOTOR, BLACK_METAL), // Z motor
    leadScrew(-0.155, 0.265, -0.095, 0.34),
    b(0.2, 0.14, -0.065, 0.042, 0.042, 0.042, MOTOR, BLACK_METAL), // X motor
    ...head(0.03, 0.14, -0.062),
    // bed: carriage plate, springs, heated bed, build surface
    alu(0, 0.048, 0, 0.235, 0.006, 0.235, GREY, STEEL),
    ...corners.map(([x, z]) => cy(x, 0.055, z, 0.012, 0.008, SPRING, { detail: 1 })),
    ...corners.map(([x, z]) => cy(x, 0.041, z, 0.02, 0.01, '#e8e8e8', { ...PLASTIC, detail: 2 })),
    b(0, 0.061, 0, 0.235, 0.004, 0.235, BLACK, PLASTIC),
    b(0, 0.0655, 0, 0.235, 0.005, 0.235, surface, glass ? { ...GLOSS, bevel: 0 } : PLASTIC),
    b(0, 0.061, 0.1185, 0.19, 0.003, 0.002, '#ff8a5c', { glow: true, bevel: 0 }), // heated bed
    ...[-0.06, 0.06].map((x) => b(x, 0.072, 0.115, 0.02, 0.008, 0.012, BLACK, { detail: 2 })),
    // control box on a bracket beside the bed, LCD and knob
    alu(0.08, 0.015, 0.1, 0.14, 0.03, 0.04, frame),
    pl(0.19, 0.045, 0.1, 0.12, 0.09, 0.2, '#25272b'),
    ...(v2
      ? [screen(0.19, 0.062, 0.2015, 0.09, 0.05)]
      : [screen(0.17, 0.062, 0.2015, 0.062, 0.032)]),
    dial(v2 ? 0.19 : 0.225, v2 ? 0.032 : 0.062, 0.208, 0.025, knob),
    // filament spool on its rod behind the top brace
    alu(0, 0.474, -0.145, 0.04, 0.028, 0.012, frame),
    cy(0, 0.48, -0.19, 0.012, 0.12, GREY, { ...STEEL, r: [Math.PI / 2, 0, 0] }),
    ...spool(0, 0.48, -0.202, spoolC, { spin: true }),
    ...(v2
      ? [
          pl(0, 0.03, 0.255, 0.14, 0.05, 0.025, DARK),
          b(0, 0.04, 0.2685, 0.06, 0.006, 0.004, GREY, { detail: 2 }),
        ]
      : []),
    ...(pro ? [pl(0.1, 0.045, -0.2, 0.1, 0.09, 0.07, '#25272b')] : []),
    ...(neo
      ? [
          pl(-0.015, 0.145, -0.05, 0.022, 0.03, 0.022, BLACK),
          cy(-0.015, 0.12, -0.05, 0.004, 0.02, '#c0392b', { detail: 2 }),
        ]
      : []),
  ];
}

const BLACKFRAME = '#25272b';
const RED = '#b8352b';
const BLUE = '#2a5aa8';
const tags = 'fdm cartesian bed slinger ender creality 3d printer filament';

const mk = (label: string, spec: Spec, extra = ''): Def =>
  mkPrinter(`${label}, 235 x 235 bed`, `${tags} ${extra}`, ender(spec));

export const BEDSLINGERS: Record<string, Def> = {
  it_printer_fdm_235: mk('FDM 3D printer, bed-slinger', {
    frame: BLACKFRAME,
    surface: '#2b2b2d',
    knob: '#e8e8e8',
    spoolC: '#ecebe8',
  }),
  it_printer_fdm_235_pro: mk(
    'FDM 3D printer, bed-slinger Pro, magnetic plate',
    { frame: BLACKFRAME, surface: '#3a3b3f', knob: '#2f6fb0', spoolC: '#2c5fa8', pro: true },
    'pro magnetic',
  ),
  it_printer_fdm_235_v2: mk(
    'FDM 3D printer, bed-slinger V2, glass bed',
    {
      frame: BLACKFRAME,
      surface: '#16181b',
      glass: true,
      knob: '#e8e8e8',
      spoolC: '#e8761f',
      v2: true,
    },
    'v2 glass drawer',
  ),
  it_printer_fdm_235_neo: mk(
    'FDM 3D printer, bed-slinger Neo, auto levelling',
    { frame: DARK, surface: '#d8c37a', knob: '#c0392b', spoolC: '#8d9298', neo: true },
    'neo cr touch bltouch probe',
  ),
  it_printer_fdm_235_red: mk(
    'FDM 3D printer, bed-slinger, red frame',
    { frame: RED, surface: '#2b2b2d', knob: '#e8e8e8', spoolC: '#1c1d20', pro: true },
    'red anodised',
  ),
  it_printer_fdm_235_blue: mk(
    'FDM 3D printer, bed-slinger, blue frame',
    { frame: BLUE, surface: '#16181b', glass: true, knob: '#e8e8e8', spoolC: '#ecebe8' },
    'blue anodised',
  ),
};
