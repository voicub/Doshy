// Standalone desk gadgets: webcam, boom-arm microphone, headphones on a stand, e-reader, digital photo frames, smart display.
import type { Def } from './catalog.utils';
import { head, LED, strut, tech } from './catalog-items-tech-kit.utils';
import { b, BLACK_METAL, cy, FAB, LEATHER, PLASTIC, sp, STEEL, WOOD } from './parts-kit.utils';

const HALF_PI = Math.PI / 2;
const BLUE = '#7fb2ff';

function webcam(): Def {
  return tech(
    'Webcam full HD on a desk stand',
    'Office',
    'webcam camera video conference streaming usb desk stand 1080p',
    [
      cy(0, 0.007, 0, 0.07, 0.014, '#1c1d20', { ...PLASTIC, bevel: 0.003 }),
      cy(0, 0.05, 0, 0.016, 0.07, '#2a2c30', BLACK_METAL),
      b(0, 0.098, 0, 0.09, 0.032, 0.03, '#1c1d20', { ...PLASTIC, bevel: 0.008 }),
      cy(0, 0.098, 0.0155, 0.022, 0.004, '#050508', { r: [HALF_PI, 0, 0], rough: 0.05 }),
      cy(0, 0.098, 0.0152, 0.03, 0.002, LED, { glow: true, r: [HALF_PI, 0, 0] }),
    ],
    {},
  );
}

/** Broadcast mic on a clamp boom arm: pole, horizontal boom, shock mount, capsule and pop filter. */
function micBoom(): Def {
  const zp = -0.12;
  const zm = 0.3; // mic centre
  return tech(
    'Microphone on a boom arm, black',
    'Office',
    'microphone mic boom arm podcast streaming recording desk clamp pop filter',
    [
      b(0, 0.006, zp, 0.1, 0.012, 0.08, '#1c1d20', { ...BLACK_METAL, bevel: 0.003 }),
      cy(0, 0.21, zp, 0.03, 0.4, '#2a2c30', BLACK_METAL),
      sp(0, 0.41, zp, 0.045, '#2a2c30', BLACK_METAL),
      b(0, 0.41, (zp + zm) / 2, 0.025, 0.025, zm - zp, '#2a2c30', BLACK_METAL),
      cy(0, 0.395, zm, 0.075, 0.02, '#1c1d20', { ...PLASTIC, detail: 1 }),
      cy(0, 0.36, zm, 0.055, 0.16, '#26282c', { ...STEEL, r: [HALF_PI, 0, 0] }),
      sp(0, 0.36, zm + 0.08, 0.055, '#3a3d42', { ...STEEL, detail: 1 }),
      cy(0, 0.36, zm - 0.08, 0.058, 0.004, LED, { glow: true, r: [HALF_PI, 0, 0] }),
      cy(0, 0.36, zm + 0.13, 0.12, 0.003, '#101113', { ...FAB, r: [HALF_PI, 0, 0] }),
    ],
    {},
  );
}

/** Over-ear headphones hung on a pole stand: arched band, two cups with pads, a small status LED on each cup. */
function headphones(label: string, tags: string, [ph, band, base]: [string, string, string]): Def {
  const cup = (s: 1 | -1) => [
    cy(s * 0.085, 0.27, 0, 0.09, 0.035, ph, { ...PLASTIC, r: [0, 0, HALF_PI] }),
    cy(s * 0.0665, 0.27, 0, 0.085, 0.012, band, { ...LEATHER, r: [0, 0, HALF_PI], detail: 1 }),
    b(s * 0.078, 0.31, 0, 0.01, 0.07, 0.025, ph, { ...PLASTIC, r: [0, 0, s * 0.15] }),
    sp(s * 0.1035, 0.25, 0.02, 0.006, LED, { glow: true, detail: 2 }),
  ];
  return tech(
    label,
    'Office',
    `headphones headset over ear audio music gaming stand ${tags}`,
    [
      cy(0, 0.0075, 0, 0.12, 0.015, base, { ...STEEL, bevel: 0.002 }),
      cy(0, 0.17, 0, 0.022, 0.31, base, STEEL),
      b(0, 0.345, 0, 0.15, 0.014, 0.04, ph, PLASTIC),
      b(0, 0.336, 0, 0.1, 0.008, 0.03, band, { ...LEATHER, detail: 1 }),
      ...cup(-1),
      ...cup(1),
    ],
    {},
  );
}

/** 6" e-reader leaning on a small wooden wedge. The pale e-ink colour is the off state of its glow panel. */
function ereader(): Def {
  const [w, h, a, zb, yb] = [0.116, 0.16, 0.33, 0.02, 0.03];
  return tech(
    'E-reader 6" on a stand',
    'Office',
    'ereader e-reader ebook kindle e-ink tablet reading book screen stand',
    [
      b(0, 0.015, -0.01, 0.13, 0.03, 0.11, '#8b6a4a', { ...WOOD, bevel: 0.003 }),
      strut(
        0,
        [-0.05, 0.03],
        [zb - h * 0.5 * Math.sin(a) - 0.005, yb + h * 0.5 * Math.cos(a)],
        0.06,
        0.012,
        '#8b6a4a',
        WOOD,
      ),
      ...head({
        x: 0,
        y: yb + (h / 2) * Math.cos(a),
        z: zb - (h / 2) * Math.sin(a) + 0.002,
        w,
        h,
        body: '#2a2c30',
        t: 0.008,
        bz: 0.01,
        chin: 0.018,
        bulge: 0,
        screen: '#cfcdc4',
        pitch: -a,
      }),
    ],
    {},
  );
}

/** 10" digital photo frame on a rear leg; the picture is the glow panel. */
function photoFrame(label: string, tags: string, wood: string): Def {
  const [w, h, a] = [0.26, 0.19, 0.2];
  const yc = (h / 2) * Math.cos(a) + 0.001;
  const zc = (h / 2) * Math.sin(a) * -1;
  return tech(
    label,
    'Decor',
    `photo frame digital picture wifi slideshow ${tags}`,
    [
      strut(0, [-0.12, 0.005], [zc - 0.015, yc + 0.02], 0.03, 0.01, wood, WOOD),
      ...head({
        x: 0,
        y: yc,
        z: zc,
        w,
        h,
        body: wood,
        t: 0.022,
        bz: 0.022,
        chin: 0.022,
        bulge: 0,
        pitch: -a,
      }),
    ],
    { light: { y: yc, color: BLUE } },
  );
}

/** Smart display: a tilted 10" touch screen on a fabric speaker body. */
function smartDisplay(): Def {
  const a = 0.25;
  const [w, h] = [0.25, 0.17];
  const yc = 0.062 + (h / 2) * Math.cos(a);
  return tech(
    'Smart display 10" with speaker',
    'Appliances',
    'smart display screen assistant echo show nest hub speaker touch kitchen alexa google',
    [
      b(0, 0.065, -0.06, 0.23, 0.13, 0.07, '#d8d4cc', { ...FAB, bevel: 0.01 }),
      b(0, 0.03, 0.02, 0.2, 0.06, 0.04, '#2a2c30', PLASTIC),
      ...head({
        x: 0,
        y: yc,
        z: 0.012 - (h / 2) * Math.sin(a),
        w,
        h,
        body: '#1c1d20',
        t: 0.02,
        bz: 0.01,
        chin: 0.015,
        bulge: 0,
        pitch: -a,
      }),
    ],
    { light: { y: yc, color: BLUE } },
  );
}

export const ITEMS_TECH_GADGETS: Record<string, Def> = {
  it_webcam_stand: webcam(),
  it_mic_boom_arm: micBoom(),
  it_headphones_stand_black: headphones('Headphones on a stand, black', 'black', [
    '#26282c',
    '#3a3d42',
    '#2e3036',
  ]),
  it_headphones_stand_white: headphones('Headphones on a stand, white', 'white', [
    '#e8e8ea',
    '#c9c4bc',
    '#c9ccd1',
  ]),
  it_ereader_stand: ereader(),
  it_photo_frame_digital_walnut: photoFrame(
    'Digital photo frame 10", walnut',
    'walnut wood',
    '#5b4636',
  ),
  it_photo_frame_digital_white: photoFrame('Digital photo frame 10", white', 'white', '#ecebe7'),
  it_smart_display_desk: smartDisplay(),
};
