// Standalone laptops (open with a lit screen and keyboard, closed), a tablet on a stand and a phone on a charging stand. Screens and key lighting are `glow` parts.
import type { Def } from './catalog.utils';
import { head, LED, strut, tech } from './catalog-items-tech-kit.utils';
import { b, cy, PLASTIC, RUBBER } from './parts-kit.utils';

type Laptop = {
  label: string;
  tags: string;
  w: number;
  d: number;
  t: number; // base thickness
  body: string;
  keys?: string; // key backlight colour (the keycaps stay dark)
  gaming?: true;
};
const ALU = { tex: 'metal', metal: 0.8, rough: 0.4, bevel: 0.004 } as const;
const LID_TILT = 0.3; // radians back from upright, about 107 degrees open
const KEYS = '#26282c';

function openLaptop(o: Laptop): Def {
  const { w, d, t, body } = o;
  const lidH = d * 0.97;
  const lidY = t + (lidH / 2) * Math.cos(LID_TILT);
  const lidZ = -d / 2 - (lidH / 2) * Math.sin(LID_TILT) + 0.006;
  const zone = d * 0.42; // the key area
  const pitch = zone / 5.2;
  const rows = [0, 1, 2, 3, 4].map((i) =>
    b(0, t + 0.003, -d * 0.1 + (i - 2) * pitch, w - 0.055, 0.003, pitch * 0.78, KEYS, {
      ...PLASTIC,
      detail: 1,
    }),
  );
  return tech(
    o.label,
    'Office',
    `laptop notebook computer pc portable ${o.tags}`,
    [
      b(0, t / 2, 0, w, t, d, body, ALU),
      b(0, t + 0.0008, -d * 0.1, w - 0.05, 0.0016, zone, o.keys ?? '#1b1d21', { glow: true }),
      ...rows,
      b(0, t + 0.0006, d * 0.3, w * 0.36, 0.0012, d * 0.28, '#8d9197', {
        rough: 0.25,
        detail: 1,
      }),
      cy(0, t + 0.003, -d / 2 + 0.004, 0.012, w * 0.5, '#2a2c30', {
        ...PLASTIC,
        r: [0, 0, Math.PI / 2],
        detail: 1,
      }),
      ...head({
        x: 0,
        y: lidY,
        z: lidZ,
        w,
        h: lidH,
        body,
        t: 0.008,
        bz: 0.007,
        chin: 0.012,
        bulge: 0,
        pitch: -LID_TILT,
      }),
      ...(o.gaming
        ? [
            b(0, t * 0.5, d / 2 + 0.0005, w * 0.8, 0.004, 0.002, '#7a3cff', { glow: true }),
            b(0, t * 0.5, -d / 2 - 0.001, w * 0.7, t * 0.5, 0.004, '#15161a', {
              ...PLASTIC,
              detail: 1,
            }),
          ]
        : []),
    ],
    { light: { y: lidY, color: '#7fb2ff' } },
  );
}

function closed({ w, d, t, body, label, tags }: Laptop): Def {
  return tech(
    label,
    'Office',
    `laptop notebook computer pc portable closed lid ${tags}`,
    [
      b(0, t / 2, 0, w, t, d, body, ALU),
      b(0, t + 0.004, 0, w, 0.008, d, body, ALU),
      b(0, t + 0.0081, 0, 0.03, 0.0008, 0.03, '#c9ccd1', { metal: 1, rough: 0.2, detail: 2 }),
      b(0, t * 0.5, d / 2 + 0.0005, 0.01, 0.002, 0.002, LED, { glow: true }),
      b(-w * 0.4, 0.0015, d * 0.4, 0.02, 0.003, 0.02, '#1a1a1d', { ...RUBBER, detail: 2 }),
    ],
    {},
  );
}

const SILVER = '#c4c7cc';
const GREY = '#6b6f76';
const WHITE = '#e8e8ea';
const BLACK = '#25272b';
const SIZES = {
  13: { w: 0.3, d: 0.21, t: 0.016 },
  14: { w: 0.31, d: 0.215, t: 0.013 },
  15: { w: 0.355, d: 0.24, t: 0.018 },
  17: { w: 0.395, d: 0.275, t: 0.024 },
} as const;
const lap = (inch: keyof typeof SIZES, colour: string, name: string): Laptop => ({
  ...SIZES[inch],
  body: colour,
  label: `Laptop ${inch}", ${name}`,
  tags: `${inch} inch ${name}`,
});
const GAMING = {
  15: { w: 0.36, d: 0.265, t: 0.027 },
  17: { w: 0.4, d: 0.29, t: 0.029 },
} as const;
const gaming = (inch: keyof typeof GAMING): Laptop => ({
  ...GAMING[inch],
  body: BLACK,
  keys: '#3a1d6e',
  gaming: true,
  label: `Gaming laptop ${inch}", black, RGB keys`,
  tags: `gaming rgb ${inch} inch black`,
});

/** 10.9" tablet leaning in a cradle: a column under its bottom edge and a strut at the back. */
function tablet(): Def {
  const [w, h, a, zb, yb] = [0.247, 0.178, 0.3, 0.03, 0.09];
  const yc = yb + (h / 2) * Math.cos(a);
  const backZ = zb - h * 0.45 * Math.sin(a) - 0.006;
  const backY = yb + h * 0.45 * Math.cos(a);
  return tech(
    'Tablet 11" on a desk stand',
    'Office',
    'tablet ipad android screen display stand dock desk 11 inch',
    [
      b(0, 0.007, -0.01, 0.17, 0.014, 0.16, '#b9bcc2', { ...ALU, bevel: 0.003 }),
      b(0, (0.014 + yb) / 2, zb, 0.09, yb - 0.014, 0.025, '#b9bcc2', ALU),
      strut(0, [-0.06, 0.014], [backZ, backY], 0.04, 0.02, '#b9bcc2', ALU),
      ...head({
        x: 0,
        y: yc,
        z: zb - (h / 2) * Math.sin(a) + 0.004,
        w,
        h,
        body: '#2b2d31',
        t: 0.007,
        bz: 0.012,
        chin: 0.012,
        bulge: 0,
        pitch: -a,
      }),
    ],
    { light: { y: yc, color: '#7fb2ff' } },
  );
}

/** Phone leaning back on a wireless charging stand; the charger LED is a glow part. */
function phoneStand(): Def {
  const [w, h, a, zb, yb] = [0.072, 0.15, 0.35, 0.02, 0.03];
  const yc = yb + (h / 2) * Math.cos(a);
  return tech(
    'Phone on a wireless charging stand',
    'Office',
    'phone smartphone iphone android charger wireless charging stand dock qi',
    [
      b(0, 0.007, -0.01, 0.09, 0.014, 0.11, '#e4e4e6', { ...PLASTIC, bevel: 0.004 }),
      b(0, (0.014 + yb) / 2, zb + 0.002, 0.07, yb - 0.014, 0.02, '#e4e4e6', PLASTIC),
      strut(
        0,
        [-0.04, 0.014],
        [zb - h * 0.5 * Math.sin(a) - 0.005, yb + h * 0.5 * Math.cos(a)],
        0.05,
        0.012,
        '#e4e4e6',
        PLASTIC,
      ),
      ...head({
        x: 0,
        y: yc,
        z: zb - (h / 2) * Math.sin(a) + 0.002,
        w,
        h,
        body: '#1c1d20',
        t: 0.008,
        bz: 0.004,
        chin: 0.006,
        bulge: 0,
        pitch: -a,
      }),
      b(0, 0.007, 0.0455, 0.025, 0.003, 0.002, LED, { glow: true }),
    ],
    {},
  );
}

export const ITEMS_TECH_LAPTOPS: Record<string, Def> = {
  it_laptop_13_silver: openLaptop(lap(13, SILVER, 'silver')),
  it_laptop_13_grey: openLaptop(lap(13, GREY, 'space grey')),
  it_laptop_15_silver: openLaptop(lap(15, SILVER, 'silver')),
  it_laptop_15_grey: openLaptop(lap(15, GREY, 'space grey')),
  it_laptop_17_grey: openLaptop(lap(17, GREY, 'space grey')),
  it_ultrabook_14_white: openLaptop({
    ...lap(14, WHITE, 'white ultrabook'),
    label: 'Ultrabook 14", white',
  }),
  it_laptop_gaming_15: openLaptop(gaming(15)),
  it_laptop_gaming_17: openLaptop(gaming(17)),
  it_laptop_closed_14_silver: closed(lap(14, SILVER, 'closed, silver')),
  it_laptop_closed_14_grey: closed(lap(14, GREY, 'closed, space grey')),
  it_tablet_stand_11: tablet(),
  it_phone_charging_stand: phoneStand(),
};
