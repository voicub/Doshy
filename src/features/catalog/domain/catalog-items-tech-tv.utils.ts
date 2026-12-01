// Standalone televisions with their own table feet (no bench included) and table projectors. Screens and lenses are `glow` parts so a linked media player lights them.
import type { Def } from './catalog.utils';
import { head, LED, tech } from './catalog-items-tech-kit.utils';
import { b, BLACK_METAL, cy, FAB, PLASTIC, RUBBER, sp } from './parts-kit.utils';

const HALF_PI = Math.PI / 2;
const IN = 0.0254;
const TV_BODY = '#1c1d20';
const FOOT_H = 0.075; // clearance under the panel
const TV_Z = -0.04; // panel centre, over the posts

/** A 16:9 TV on two blade feet that sit on any bench, shelf or table. Feet are set in from the ends like a real set's. */
function tv(inch: number): Def {
  const w = inch * IN * 0.8716;
  const h = inch * IN * 0.4903;
  const yc = FOOT_H + h / 2;
  const fx = w * 0.36;
  return tech(
    `TV ${inch}" with table feet`,
    'Appliances',
    `tv television screen smart 4k uhd oled qled led ${inch} inch table feet stand`,
    [
      ...[-fx, fx].flatMap((x) => [
        b(x, 0.006, -0.02, 0.16, 0.012, 0.18, TV_BODY, { ...BLACK_METAL, bevel: 0.003 }),
        b(x, 0.045, TV_Z, 0.04, 0.066, 0.025, TV_BODY, BLACK_METAL),
      ]),
      ...head({
        x: 0,
        y: yc,
        z: TV_Z,
        w,
        h,
        body: TV_BODY,
        t: 0.035,
        bz: 0.006,
        chin: 0.014,
        bulge: 0.025,
      }),
      b(0, FOOT_H + 0.007, TV_Z + 0.0185, 0.008, 0.004, 0.002, LED, { glow: true, detail: 2 }),
    ],
    { light: { y: yc, color: '#7fb2ff' } },
  );
}

/** Table projector: white body, big lens (a glowing face when on), vents, buttons and an indicator. */
function projector(): Def {
  return tech(
    'Projector, table or ceiling {wd}',
    'Appliances',
    'projector beamer home cinema table ceiling lcd dlp 1080p 4k movie',
    [
      ...[-0.11, 0.11].flatMap((x) =>
        [-0.08, 0.08].map((z) => cy(x, 0.006, z, 0.03, 0.012, '#0d0d0f', RUBBER)),
      ),
      b(0, 0.07, 0, 0.3, 0.116, 0.22, '#ecebe7', { ...PLASTIC, bevel: 0.012 }),
      cy(-0.06, 0.07, 0.11, 0.1, 0.03, '#1c1d20', { ...PLASTIC, r: [HALF_PI, 0, 0] }),
      cy(-0.06, 0.07, 0.1255, 0.082, 0.004, '#1b2a44', {
        glow: true,
        rough: 0.05,
        r: [HALF_PI, 0, 0],
      }),
      b(0.08, 0.1, 0.1105, 0.09, 0.03, 0.002, '#c9c8c3', { ...PLASTIC, detail: 1 }),
      ...[0, 1, 2, 3, 4].map((i) =>
        b(0.08, 0.04 + i * 0.012, 0.1105, 0.09, 0.004, 0.002, '#9a9994', { detail: 2 }),
      ),
      b(0.115, 0.13, 0.1, 0.01, 0.003, 0.006, LED, { glow: true, detail: 2 }),
    ],
    {},
  );
}

/** Pocket cube projector with a fabric speaker side and a front lens. */
function cube(): Def {
  return tech(
    'Portable mini projector, cube {wd}',
    'Appliances',
    'projector mini portable pico cube pocket smart battery',
    [
      b(0, 0.07, 0, 0.14, 0.14, 0.14, '#2a2c30', { ...PLASTIC, bevel: 0.014 }),
      b(0, 0.0705, 0.0705, 0.1, 0.1, 0.002, '#26282c', { ...FAB, detail: 1 }),
      cy(0, 0.085, 0.072, 0.045, 0.01, '#101113', { ...PLASTIC, r: [HALF_PI, 0, 0] }),
      cy(0, 0.085, 0.0775, 0.034, 0.002, '#1b2a44', {
        glow: true,
        rough: 0.05,
        r: [HALF_PI, 0, 0],
      }),
      sp(0, 0.04, 0.0715, 0.008, LED, { glow: true }),
    ],
    {},
  );
}

export const ITEMS_TECH_TV: Record<string, Def> = {
  ...Object.fromEntries([32, 43, 50, 55, 65, 75].map((i) => [`it_tv_${i}_feet`, tv(i)])),
  it_projector_table_white: projector(),
  it_projector_cube_mini: cube(),
};
