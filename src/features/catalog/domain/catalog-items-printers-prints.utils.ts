// Small decorative 3D prints: the benchy boat, a spiral vase-mode vase and an articulated dragon.
import type { Def, Part } from './catalog.utils';
import { b, cy, sp, turned, PLASTIC } from './parts-kit.utils';
import { mkPrinter } from './catalog-items-printers-kit.utils';

const SILK: Part['tex'] = 'plastic';
const WHITE = '#ecebe8';
const EYE = '#1c1d20';

const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0');
/** Colour `t` (0..1) of the way from `a` to `c`: a silk gradient along the dragon's body. */
const lerp = (a: string, c: string, t: number) => {
  const [x, y] = [parseInt(a.slice(1), 16), parseInt(c.slice(1), 16)];
  const ch = (s: number) => hex(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
  return `#${ch(16)}${ch(8)}${ch(0)}`;
};

const tags = 'printed 3d print decoration ornament desk toy gift';
const prop = { cat: 'Decor' } as const;

/** The 60 mm test boat: hull with a pointed bow, cabin, roof and chimney; the bow points to the front. */
function benchy(hull: string, roof: string): Part[] {
  const o = { ...PLASTIC, rough: 0.55 };
  return [
    b(0, 0.011, -0.006, 0.031, 0.022, 0.04, hull, o),
    b(0, 0.011, 0.014, 0.022, 0.022, 0.022, hull, { ...o, r: [0, Math.PI / 4, 0] }),
    b(0, 0.0315, -0.012, 0.022, 0.019, 0.026, WHITE, o),
    b(0, 0.043, -0.012, 0.026, 0.004, 0.03, roof, o),
    cy(0, 0.0415, 0.006, 0.007, 0.014, roof, o),
    b(0, 0.0245, 0.004, 0.024, 0.005, 0.004, WHITE, { ...o, detail: 2 }),
  ];
}

/** A wavy vase printed in vase mode: one lathe, ripples in its wall. */
function vase(h: number, r: number, c: string): Part[] {
  const n = 16;
  const profile = Array.from({ length: n + 1 }, (_, i): [number, number] => {
    const t = i / n;
    const belly = 0.62 + 0.38 * Math.sin(Math.PI * Math.min(1, t * 1.15));
    return [r * belly * (1 + 0.07 * Math.sin(t * 6 * Math.PI)) * (i === 0 ? 0.8 : 1), h * t];
  });
  return [turned(0, 0, 0, profile, c, { tex: SILK, rough: 0.25 })];
}

/** Articulated dragon lying in an S: a chain of balls that tapers, a head with horns, folded wings and four feet. */
function dragon(c1: string, c2: string): Part[] {
  const n = 14;
  const x0 = -0.12;
  const seg = Array.from({ length: n }, (_, i) => {
    const d = 0.03 - i * 0.0014;
    const z = 0.03 * Math.sin(i * 0.55);
    return sp(x0 + i * 0.02, d / 2, z, d, lerp(c1, c2, i / (n - 1)), { tex: SILK, rough: 0.3 });
  });
  const z0 = 0;
  // wings: thin plates over the shoulders, tipped up at their outer edge
  const w = (s: number): Part =>
    b(-0.06, 0.036, 0.03 * Math.sin(3 * 0.55) + s * 0.034, 0.05, 0.003, 0.036, lerp(c1, c2, 0.3), {
      tex: SILK,
      r: [-s * 0.35, 0, 0],
      bevel: 0.001,
    });
  return [
    ...seg,
    sp(x0 - 0.03, 0.02, z0, 0.036, c1, { tex: SILK, rough: 0.3 }), // head
    sp(x0 - 0.05, 0.016, z0, 0.02, c1, { tex: SILK, rough: 0.3 }), // snout
    ...[-1, 1].flatMap((s) => [
      cy(x0 - 0.034, 0.042, z0 + s * 0.012, 0.006, 0.02, '#f0e6c8', { r: [s * 0.5, 0, 0.6] }),
      sp(x0 - 0.045, 0.026, z0 + s * 0.01, 0.006, EYE, { detail: 2 }),
      sp(x0 + 0.06, 0.008, 0.03 * Math.sin(3 * 0.55) + s * 0.02, 0.016, c1, { tex: SILK }),
      sp(x0 + 0.14, 0.007, 0.03 * Math.sin(7 * 0.55) + s * 0.016, 0.014, c2, { tex: SILK }),
      w(s),
    ]),
  ];
}

const vases: [string, string, string, number, number][] = [
  ['teal', 'teal', '#2fa7a0', 0.2, 0.05],
  ['gold', 'gold silk', '#d1a14a', 0.14, 0.045],
  ['purple', 'purple', '#7a5ab8', 0.1, 0.04],
];

export const PRINTS: Record<string, Def> = {
  it_print_benchy_teal: mkPrinter(
    'Benchy boat, 3D print, teal, 60 mm',
    `${tags} benchy boat tugboat test model`,
    benchy('#2fa7a0', '#c8312b'),
    prop,
  ),
  it_print_benchy_red: mkPrinter(
    'Benchy boat, 3D print, red, 60 mm',
    `${tags} benchy boat tugboat test model`,
    benchy('#c8312b', '#2c5fa8'),
    prop,
  ),
  it_print_dragon_fire: mkPrinter(
    'Articulated dragon, 3D print, orange to yellow, 33 cm',
    `${tags} articulated dragon flexi toy`,
    dragon('#e8761f', '#e8c23a'),
    prop,
  ),
  it_print_dragon_ocean: mkPrinter(
    'Articulated dragon, 3D print, blue to green, 33 cm',
    `${tags} articulated dragon flexi toy`,
    dragon('#2c5fa8', '#3fa98f'),
    prop,
  ),
  ...Object.fromEntries(
    vases.map(([id, name, c, h, r]) => [
      `it_print_vase_${id}`,
      mkPrinter(
        `Vase, spiral vase-mode print, ${name}, ${Math.round(h * 100)} cm`,
        `${tags} vase flower pot spiral wavy`,
        vase(h, r, c),
        prop,
      ),
    ]),
  ),
};
