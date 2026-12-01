// Standalone desktop computers and small network gear: PC towers (glass panel, RGB fans that turn while the entity runs), mini PCs, switch, UPS, external drive.
import type { Def, Part } from './catalog.utils';
import { LED, tech } from './catalog-items-tech-kit.utils';
import { b, BLACK_METAL, cy, PLASTIC, RUBBER } from './parts-kit.utils';

const HALF_PI = Math.PI / 2;
const GLASS = '#6c7580';
const RGB = '#5b3cd6';
const GREEN = '#9fd7a8';
const ALU = { tex: 'metal', metal: 0.8, rough: 0.4 } as const;

/** An RGB case fan facing front: a dark frame disc with two glowing blades that turn about the fan's centre. */
function fan(x: number, y: number, z: number, dia: number): Part[] {
  const spin = { axis: 'z', rpm: 420 } as const;
  return [
    cy(x, y, z, dia, 0.004, '#111214', { ...PLASTIC, r: [HALF_PI, 0, 0] }),
    b(x, y, z + 0.0025, dia * 0.92, 0.012, 0.003, RGB, { glow: true, spin }),
    b(x, y, z + 0.0025, 0.012, dia * 0.92, 0.003, RGB, { glow: true, spin }),
  ];
}

/** Full ATX tower: steel shell, three RGB front fans, tempered glass on the right side showing board, RAM, cooler and a graphics card whose fans turn. */
function atx(): Def {
  const steel = '#1a1b1e';
  const gpuFan = (z: number) =>
    [0, 1].map((i) =>
      b(0.012, 0.17, z, 0.004, i ? 0.07 : 0.008, i ? 0.008 : 0.07, RGB, {
        glow: true,
        spin: { axis: 'x', rpm: 500 },
      }),
    );
  return tech(
    'Gaming PC tower ATX, glass panel, RGB',
    'Office',
    'pc computer desktop tower atx case gaming glass rgb fans gpu workstation',
    [
      ...[-0.09, 0.09].flatMap((x) =>
        [-0.19, 0.19].map((z) => cy(x, 0.012, z, 0.03, 0.024, '#0d0d0f', RUBBER)),
      ),
      b(0, 0.03, 0, 0.21, 0.012, 0.45, steel, BLACK_METAL),
      b(0, 0.474, 0, 0.21, 0.012, 0.45, steel, BLACK_METAL),
      b(-0.099, 0.252, 0, 0.012, 0.432, 0.45, steel, BLACK_METAL),
      b(0, 0.252, -0.219, 0.21, 0.432, 0.012, steel, BLACK_METAL),
      b(0, 0.252, 0.219, 0.21, 0.432, 0.012, '#17181b', BLACK_METAL),
      b(0.102, 0.252, 0, 0.006, 0.432, 0.438, GLASS, { glass: true }),
      b(-0.088, 0.29, -0.02, 0.004, 0.33, 0.27, '#1b1f24', PLASTIC),
      b(-0.04, 0.36, -0.1, 0.07, 0.12, 0.09, '#2b2d31', BLACK_METAL),
      cy(-0.003, 0.36, -0.1, 0.085, 0.012, '#9aa0a6', { ...ALU, r: [0, 0, HALF_PI] }),
      ...[-0.04, -0.02].map((z) =>
        b(-0.07, 0.37, z, 0.008, 0.13, 0.008, '#a45cff', { glow: true }),
      ),
      b(-0.02, 0.17, 0.04, 0.05, 0.055, 0.28, '#222428', PLASTIC),
      b(0.006, 0.17, 0.04, 0.004, 0.058, 0.28, '#17181b', PLASTIC),
      ...gpuFan(-0.02),
      ...gpuFan(0.1),
      b(0, 0.085, -0.03, 0.19, 0.09, 0.3, '#121316', PLASTIC),
      b(0.099, 0.1, -0.1, 0.004, 0.003, 0.2, RGB, { glow: true, detail: 1 }),
      ...[0.115, 0.255, 0.395].flatMap((y) => fan(0, y, 0.227, 0.12)),
      cy(-0.06, 0.4805, 0.19, 0.016, 0.002, '#8a8d92', { ...ALU, detail: 2 }),
      b(0.06, 0.4805, 0.19, 0.012, 0.002, 0.003, LED, { glow: true, detail: 2 }),
    ],
    { perch: false },
  );
}

function miniTower(): Def {
  const steel = '#202226';
  return tech(
    'Mini tower PC, mesh front',
    'Office',
    'pc computer desktop tower mini micro atx mesh case office',
    [
      ...[-0.07, 0.07].flatMap((x) =>
        [-0.14, 0.14].map((z) => cy(x, 0.01, z, 0.026, 0.02, '#0d0d0f', RUBBER)),
      ),
      b(0, 0.215, 0, 0.19, 0.39, 0.4, steel, BLACK_METAL),
      b(0, 0.215, 0.2, 0.17, 0.35, 0.004, '#101113', { ...BLACK_METAL, detail: 1 }),
      b(0.096, 0.215, 0, 0.004, 0.37, 0.38, GLASS, { glass: true }),
      b(-0.01, 0.17, 0.0, 0.03, 0.05, 0.22, '#17181b', PLASTIC),
      ...fan(0, 0.2, 0.203, 0.14),
      b(0.0, 0.4, 0.18, 0.012, 0.002, 0.003, LED, { glow: true, detail: 2 }),
    ],
    { perch: false },
  );
}

function sff(): Def {
  return tech(
    'Small form factor PC, upright',
    'Office',
    'pc computer desktop sff small form factor slim office dell hp lenovo',
    [
      b(0, 0.0075, 0, 0.2, 0.015, 0.24, '#1d1e21', PLASTIC),
      b(0, 0.165, 0, 0.095, 0.3, 0.29, '#2a2c30', { ...PLASTIC, bevel: 0.006 }),
      b(0, 0.2, 0.146, 0.08, 0.012, 0.003, '#0a0a0c', { ...PLASTIC, detail: 1 }),
      ...[0, 1, 2, 3, 4].map((i) =>
        b(0, 0.06 + i * 0.012, 0.146, 0.07, 0.004, 0.002, '#1c1d20', { ...PLASTIC, detail: 1 }),
      ),
      cy(0, 0.265, 0.146, 0.02, 0.004, '#8a8d92', { ...ALU, r: [HALF_PI, 0, 0] }),
      cy(0, 0.265, 0.1485, 0.014, 0.002, LED, { glow: true, r: [HALF_PI, 0, 0] }),
    ],
    {},
  );
}

function nuc(): Def {
  return tech(
    'Mini PC, black {wd}',
    'Office',
    'pc computer mini nuc micro small desktop black intel',
    [
      b(0, 0.027, 0, 0.115, 0.054, 0.112, '#2c2e33', { ...PLASTIC, bevel: 0.008 }),
      b(0, 0.0545, 0, 0.1, 0.002, 0.098, '#3a3d42', { ...PLASTIC, detail: 1 }),
      b(0.03, 0.022, 0.0565, 0.016, 0.008, 0.002, '#0a0a0c', { detail: 2 }),
      b(-0.03, 0.022, 0.0565, 0.016, 0.008, 0.002, '#0a0a0c', { detail: 2 }),
      b(0, 0.03, 0.0565, 0.012, 0.003, 0.002, LED, { glow: true }),
    ],
    {},
  );
}

/** Aluminium mini PC on a hub dock: the dock lifts it to a standing height. */
function macStyle(): Def {
  return tech(
    'Mini PC, aluminium on a hub dock',
    'Office',
    'pc computer mini mac mini apple silver aluminium dock hub desktop',
    [
      b(0, 0.015, 0, 0.185, 0.03, 0.185, '#2e3036', { ...PLASTIC, bevel: 0.004 }),
      b(0, 0.048, 0, 0.197, 0.036, 0.197, '#c9ccd1', { ...ALU, bevel: 0.012 }),
      b(0, 0.044, 0.0987, 0.006, 0.003, 0.002, LED, { glow: true }),
      b(0, 0.03, 0.0932, 0.07, 0.006, 0.002, '#0a0a0c', { detail: 2 }),
      b(0.05, 0.011, 0.0928, 0.018, 0.008, 0.002, '#0a0a0c', { detail: 2 }),
      b(0.075, 0.011, 0.0928, 0.018, 0.008, 0.002, '#0a0a0c', { detail: 2 }),
    ],
    {},
  );
}

function switch8(): Def {
  const ports = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => {
    const x = -0.0735 + i * 0.021;
    return [
      b(x, 0.012, 0.0555, 0.014, 0.01, 0.002, '#0c0d0f', { detail: 2 }),
      b(x, 0.022, 0.0555, 0.004, 0.003, 0.002, GREEN, { glow: true }),
    ];
  });
  return tech(
    'Network switch, 8 ports metal',
    'Office',
    'network ethernet switch hub lan gigabit 8 port desktop',
    [b(0, 0.015, 0, 0.21, 0.03, 0.11, '#3a3d42', { ...ALU, bevel: 0.003 }), ...ports],
    {},
  );
}

function ups(): Def {
  return tech(
    'UPS battery backup 650 VA',
    'Office',
    'ups uninterruptible power supply battery backup surge protector apc',
    [
      b(0, 0.085, 0, 0.1, 0.17, 0.3, '#1c1d20', { ...PLASTIC, bevel: 0.006 }),
      b(0, 0.17, 0, 0.09, 0.002, 0.28, '#101113', { ...PLASTIC, detail: 1 }),
      b(0, 0.13, 0.151, 0.055, 0.03, 0.002, '#0b1a2a', { glow: true }),
      b(-0.025, 0.09, 0.151, 0.012, 0.012, 0.002, '#3a3d42', { ...PLASTIC, detail: 2 }),
      cy(0.02, 0.09, 0.1515, 0.016, 0.003, '#8a8d92', { ...ALU, r: [HALF_PI, 0, 0], detail: 2 }),
      b(0, 0.05, 0.151, 0.07, 0.004, 0.002, '#2a2c30', { ...PLASTIC, detail: 1 }),
      b(0, 0.03, -0.151, 0.07, 0.04, 0.002, '#0a0a0c', { detail: 2 }),
    ],
    { perch: false },
  );
}

function externalDrive(): Def {
  return tech(
    'External hard drive, 3.5" desktop',
    'Office',
    'external hard drive hdd storage backup usb disk nas desktop',
    [
      b(0, 0.0875, 0, 0.055, 0.175, 0.165, '#2a2d33', { ...PLASTIC, bevel: 0.004 }),
      b(0, 0.0875, 0.0831, 0.047, 0.165, 0.002, '#3a3d42', { ...PLASTIC, detail: 1 }),
      ...[0, 1, 2, 3, 4, 5].map((i) =>
        b(0.0276, 0.04 + i * 0.02, 0, 0.002, 0.008, 0.12, '#15161a', { detail: 2 }),
      ),
      b(0, 0.03, 0.0838, 0.025, 0.003, 0.002, LED, { glow: true }),
    ],
    {},
  );
}

export const ITEMS_TECH_PCS: Record<string, Def> = {
  it_pc_atx_tower_glass: atx(),
  it_pc_mini_tower: miniTower(),
  it_pc_sff_upright: sff(),
  it_mini_pc_black: nuc(),
  it_mini_pc_aluminium_dock: macStyle(),
  it_network_switch_8: switch8(),
  it_ups_650: ups(),
  it_external_drive_35: externalDrive(),
};
