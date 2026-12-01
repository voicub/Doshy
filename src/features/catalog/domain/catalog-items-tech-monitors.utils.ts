// Standalone computer monitors: flat on a stand, ultrawide, curved super ultrawide, portable, on a clamp arm and a dual stand. Every screen is a `glow` part.
import type { Def } from './catalog.utils';
import { head, LED, strut, tech } from './catalog-items-tech-kit.utils';
import { b, BLACK_METAL, cy, FAB } from './parts-kit.utils';

type Tone = 'black' | 'white';
const TONES: Tone[] = ['black', 'white'];
const TONE = {
  black: { body: '#1c1d20', foot: '#2a2c30' },
  white: { body: '#ecebe7', foot: '#d8d7d2' },
};
/** Width and height per inch of the diagonal. */
const RATIO = {
  '16:9': [0.8716, 0.4903],
  '21:9': [0.9191, 0.3939],
  '32:9': [0.9487, 0.267],
} as const;
const BLUE = '#7fb2ff';
const GAP = 0.08; // clearance under a stand-mounted panel
const IN = 0.0254;

const size = (inch: number, ratio: keyof typeof RATIO) => ({
  w: inch * IN * RATIO[ratio][0],
  h: inch * IN * RATIO[ratio][1],
});
const light = (y: number) => ({ y, color: BLUE });

function onStand(inch: number, ratio: keyof typeof RATIO, tone: Tone): Def {
  const { w, h } = size(inch, ratio);
  const c = TONE[tone];
  const yc = GAP + h / 2;
  const top = yc + h * 0.08;
  const kind =
    ratio === '16:9'
      ? 'Monitor'
      : ratio === '21:9'
        ? 'Ultrawide monitor'
        : 'Super ultrawide monitor';
  return tech(
    `${kind} ${inch}", ${tone}`,
    'Office',
    `monitor screen display pc computer desktop ${inch} inch ${tone} ${ratio === '16:9' ? 'flat' : 'ultrawide'}`,
    [
      b(0, 0.007, -0.02, ratio === '16:9' ? 0.22 : 0.28, 0.014, 0.19, c.foot, {
        ...BLACK_METAL,
        bevel: 0.004,
      }),
      b(0, (0.014 + top) / 2, -0.075, 0.055, top - 0.014, 0.02, c.foot, BLACK_METAL),
      ...head({ x: 0, y: yc, z: -0.045, w, h, body: c.body }),
      b(w / 2 - 0.05, GAP + 0.006, -0.0325, 0.006, 0.003, 0.002, LED, { glow: true, detail: 2 }),
    ],
    { light: light(yc) },
  );
}

/** A 49" 32:9 panel bent on a 1800R curve: five angled segments, each a glowing face. */
function superUltrawide(): Def {
  const { w, h } = size(49, '32:9');
  const R = 1.8;
  const n = 5;
  const step = w / n / R;
  const yc = GAP + h / 2;
  const segs = [-2, -1, 0, 1, 2].flatMap((i) =>
    head({
      x: R * Math.sin(i * step),
      y: yc,
      z: -0.045 + R * (1 - Math.cos(i * step)),
      w: (w / n) * 1.03,
      h,
      body: TONE.black.body,
      bz: 0.004,
      yaw: -i * step,
      bulge: i === 0 ? 0.02 : 0,
    }),
  );
  return tech(
    'Super ultrawide monitor 49", curved',
    'Office',
    'monitor screen display pc computer desktop 49 inch super ultrawide curved gaming 32:9',
    [
      b(0, 0.007, -0.03, 0.34, 0.014, 0.2, TONE.black.foot, { ...BLACK_METAL, bevel: 0.004 }),
      b(0, (0.014 + yc) / 2, -0.09, 0.07, yc - 0.014, 0.025, TONE.black.foot, BLACK_METAL),
      ...segs,
    ],
    { light: light(yc) },
  );
}

/** 15.6" travel screen propped on its folding cover: the cover is the base, a strut holds the panel back. */
function portable(): Def {
  const [w, h, a, zb, yb] = [0.357, 0.2, 0.26, 0.05, 0.012];
  const yc = yb + (h / 2) * Math.cos(a);
  const topY = yb + h * 0.75 * Math.cos(a); // where the strut meets the back of the panel
  const topZ = zb - h * 0.75 * Math.sin(a) - 0.006;
  return tech(
    'Portable monitor 15.6" on a folding cover',
    'Office',
    'portable monitor screen display travel usb-c second screen laptop extender 15 inch',
    [
      b(0, 0.005, zb - 0.07, w, 0.01, 0.2, '#3b3f46', { ...FAB, bevel: 0.003 }),
      ...head({
        x: 0,
        y: yc,
        z: zb - (h / 2) * Math.sin(a),
        w,
        h,
        body: '#1c1d20',
        t: 0.009,
        bz: 0.006,
        chin: 0.01,
        bulge: 0,
        pitch: -a,
      }),
      strut(0, [-0.11, 0.01], [topZ, topY], w * 0.5, 0.006, '#2e3138', FAB),
    ],
    { light: light(yc) },
  );
}

/** Gas-spring clamp arm: the clamp sits on the desk edge, the arm carries the panel forward. The pole and arm are part of the item. */
function onArm(inch: number, tone: Tone): Def {
  const { w, h } = size(inch, '16:9');
  const c = TONE[tone];
  const yc = 0.42;
  const zp = -0.2; // pole
  return tech(
    `Monitor ${inch}" on a clamp arm, ${tone}`,
    'Office',
    `monitor screen display pc computer desk clamp arm mount vesa ${inch} inch ${tone}`,
    [
      b(0, 0.006, zp, 0.11, 0.012, 0.09, c.foot, { ...BLACK_METAL, bevel: 0.003 }),
      cy(0, 0.012, zp + 0.045, 0.02, 0.012, c.foot, { ...BLACK_METAL, detail: 2 }),
      cy(0, 0.23, zp, 0.04, 0.44, c.foot, BLACK_METAL),
      b(0, yc, zp / 2 + 0.01, 0.045, 0.03, 0.22, c.foot, BLACK_METAL),
      cy(0, yc, zp, 0.055, 0.045, c.foot, BLACK_METAL),
      b(0, yc, 0.02, 0.1, 0.1, 0.01, c.foot, BLACK_METAL),
      ...head({ x: 0, y: yc, z: 0.06, w, h, body: c.body }),
      b(w / 2 - 0.05, yc - h / 2 + 0.006, 0.0725, 0.006, 0.003, 0.002, LED, {
        glow: true,
        detail: 2,
      }),
    ],
    { light: light(yc) },
  );
}

/** Desk pole with a cross bar carrying two angled 16:9 panels. */
function dual(inch: number, tone: Tone): Def {
  const { w, h } = size(inch, '16:9');
  const c = TONE[tone];
  const yc = GAP + 0.02 + h / 2;
  const xo = w * 0.505;
  const yaw = 0.17;
  const top = yc + 0.04;
  const side = (s: 1 | -1) => [
    ...head({ x: s * xo, y: yc, z: -0.02, w, h, body: c.body, yaw: -s * yaw }),
    b(s * xo, yc, -0.07, 0.07, 0.07, 0.05, c.foot, BLACK_METAL),
  ];
  return tech(
    `Dual monitor stand with two ${inch}" monitors, ${tone}`,
    'Office',
    `monitor screen display pc computer dual two double stand arm pair ${inch} inch ${tone} setup`,
    [
      b(0, 0.007, -0.08, 0.32, 0.014, 0.22, c.foot, { ...BLACK_METAL, bevel: 0.004 }),
      cy(0, (0.014 + top) / 2, -0.11, 0.045, top - 0.014, c.foot, BLACK_METAL),
      b(0, yc, -0.11, 2 * xo, 0.035, 0.03, c.foot, BLACK_METAL),
      ...side(-1),
      ...side(1),
    ],
    { light: light(yc) },
  );
}

export const ITEMS_TECH_MONITORS: Record<string, Def> = {
  ...Object.fromEntries(
    TONES.flatMap((t) => [
      ...[24, 27, 32].map((i) => [`it_monitor_${i}_${t}`, onStand(i, '16:9', t)]),
      [`it_monitor_34_ultrawide_${t}`, onStand(34, '21:9', t)],
    ]),
  ),
  it_monitor_49_super_ultrawide: superUltrawide(),
  it_monitor_portable_15: portable(),
  it_monitor_27_arm_black: onArm(27, 'black'),
  it_monitor_24_arm_white: onArm(24, 'white'),
  it_monitor_dual_24_black: dual(24, 'black'),
  it_monitor_dual_27_white: dual(27, 'white'),
};
