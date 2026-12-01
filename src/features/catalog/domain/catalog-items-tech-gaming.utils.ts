// Standalone gaming gear: wireless controller, VR headset on a stand, retro consoles. Light bars, lenses and power LEDs are `glow` parts.
import type { Def } from './catalog.utils';
import { LED, tech } from './catalog-items-tech-kit.utils';
import { b, BLACK_METAL, cy, FAB, FOAM, PLASTIC, RUBBER, sp } from './parts-kit.utils';

/** Dual-grip pad: body, two rounded grips, two sticks, a d-pad cross, four face buttons and a light bar on top. */
function controller(name: string, body: string, tags: string): Def {
  const stick = (x: number, z: number) => [
    cy(x, 0.053, z, 0.024, 0.014, '#1c1d20', { ...RUBBER, detail: 1 }),
    sp(x, 0.062, z, 0.022, '#2a2c30', { ...RUBBER, detail: 1 }),
  ];
  const faces = ['#d9534f', '#5cb85c', '#4a90d9', '#e0c341'];
  return tech(
    `Game controller, ${name} {wd}`,
    'Appliances',
    `game controller gamepad joypad console pc playstation xbox wireless ${tags}`,
    [
      b(0, 0.036, 0, 0.12, 0.034, 0.075, body, { ...PLASTIC, bevel: 0.014 }),
      ...[-1, 1].map((s) =>
        b(s * 0.053, 0.03, 0.012, 0.045, 0.06, 0.1, body, { shape: 'sph', ...PLASTIC }),
      ),
      ...stick(-0.03, 0.012),
      ...stick(0.03, 0.012),
      b(-0.052, 0.0535, -0.014, 0.022, 0.003, 0.007, '#1c1d20', { detail: 2 }),
      b(-0.052, 0.0535, -0.014, 0.007, 0.003, 0.022, '#1c1d20', { detail: 2 }),
      ...[
        [0.052, -0.027],
        [0.052, -0.001],
        [0.039, -0.014],
        [0.065, -0.014],
      ].map(([x, z], i) => sp(x, 0.054, z, 0.01, faces[i], { detail: 2 })),
      b(0, 0.0535, -0.03, 0.05, 0.002, 0.004, LED, { glow: true }),
    ],
    {},
  );
}

/** VR headset hung on its desk stand: visor with a glowing lens face, foam facial interface, head strap loop, weighted base. */
function vr(): Def {
  return tech(
    'VR headset on a stand',
    'Appliances',
    'vr virtual reality headset oculus meta quest goggles stand gaming',
    [
      cy(0, 0.0075, -0.07, 0.15, 0.015, '#1c1d20', { ...PLASTIC, bevel: 0.003 }),
      cy(0, 0.11, -0.07, 0.022, 0.2, '#2a2c30', BLACK_METAL),
      sp(0, 0.215, -0.07, 0.06, '#2a2c30', BLACK_METAL),
      b(0, 0.26, 0.03, 0.19, 0.1, 0.1, '#ecebe7', { ...PLASTIC, bevel: 0.025 }),
      b(0, 0.26, 0.0815, 0.17, 0.082, 0.003, '#15161a', { glow: true, rough: 0.05 }),
      b(0, 0.26, -0.03, 0.16, 0.085, 0.025, '#1c1d20', { ...FOAM, bevel: 0.008 }),
      ...[-1, 1].map((s) => b(s * 0.088, 0.265, -0.08, 0.012, 0.045, 0.12, '#3a3d42', { ...FAB })),
      b(0, 0.268, -0.155, 0.19, 0.06, 0.018, '#3a3d42', { ...FAB, bevel: 0.006 }),
      b(0, 0.3, -0.07, 0.035, 0.01, 0.17, '#3a3d42', FAB),
      b(0, 0.009, 0.006, 0.008, 0.003, 0.002, LED, { glow: true, detail: 2 }),
    ],
    {},
  );
}

/** Retro cartridge console: grey slab, centre bay with a cartridge in it, two pad ports, power and reset buttons, a power LED. */
function retro(name: string, body: string, trim: string): Def {
  return tech(
    `Retro console, ${name} {wd}`,
    'Appliances',
    `retro console snes nes nintendo sega mega drive cartridge classic gaming ${name}`,
    [
      b(0, 0.035, 0, 0.25, 0.07, 0.2, body, { ...PLASTIC, bevel: 0.006 }),
      b(0, 0.0705, 0.0, 0.18, 0.002, 0.14, trim, { ...PLASTIC, detail: 1 }),
      b(0, 0.0825, -0.02, 0.12, 0.03, 0.012, '#8a8d92', { ...PLASTIC }),
      b(0, 0.071, -0.02, 0.13, 0.004, 0.02, '#101113', { detail: 1 }),
      ...[-0.07, -0.04].map((x) =>
        b(x, 0.03, 0.1005, 0.022, 0.016, 0.002, '#101113', { detail: 2 }),
      ),
      b(0.07, 0.056, 0.1005, 0.03, 0.01, 0.003, trim, { ...PLASTIC, detail: 2 }),
      b(0.1, 0.056, 0.1005, 0.03, 0.01, 0.003, trim, { ...PLASTIC, detail: 2 }),
      b(0.1, 0.03, 0.1005, 0.008, 0.008, 0.002, LED, { glow: true }),
      ...[-0.1, 0.1].flatMap((x) =>
        [-0.08, 0.08].map((z) => cy(x, 0.002, z, 0.02, 0.004, '#0d0d0f', { ...RUBBER, detail: 2 })),
      ),
    ],
    {},
  );
}

export const ITEMS_TECH_GAMING: Record<string, Def> = {
  it_game_controller_black: controller('black', '#1f2024', 'black'),
  it_game_controller_white: controller('white', '#ecebe7', 'white'),
  it_vr_headset_stand: vr(),
  it_console_retro_grey: retro('grey', '#c9c6bf', '#8a877f'),
  it_console_retro_black: retro('black', '#26282c', '#3a3d42'),
};
