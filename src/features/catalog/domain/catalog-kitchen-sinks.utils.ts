import type { Def, Part } from './catalog.utils';
import {
  b,
  cy,
  STEEL,
  DSTEEL,
  BLACK,
  CHROME,
  CERAMIC,
  type Opt,
} from './catalog-appliances-parts.utils';
import { kdef, tap, type TapStyle } from './catalog-kitchen-kit.utils';

// Standalone kitchen sinks and taps. A sink is a low drop-in unit (flat rim, a darker bowl sunk in it) with its own tap, so it looks right on a counter
// (the editor lifts it to the counter top, `perch`) and on the floor. Every part stands on y = 0, the rim top.
const RIM = 0.03;
const BOWL = '#767b82';
const CAT = 'Kitchen & dining';
const TAGS = 'sink basin kitchen faucet tap washbasin';

/** One slice of the sink along x: a bowl, or solid rim (a drainer when `drain`). */
type Sec = { w: number; bowl?: true; drain?: true };

type Basin = {
  secs: Sec[];
  d: number;
  /** Box height of the rim, from `y0`. */
  rim?: number;
  /** Thickness of the bowl floor: the pit is `rim - floor` deep. */
  floor?: number;
  backM: number;
  frontM: number;
  y0?: number;
  c: string;
  inner: string;
  o?: Opt;
};

function basin({ secs, d, rim = RIM, floor = 0.006, backM, frontM, y0 = 0, c, inner, o }: Basin) {
  const total = secs.reduce((s, q) => s + q.w, 0);
  const z0 = -d / 2 + backM;
  const z1 = d / 2 - frontM;
  const zc = (z0 + z1) / 2;
  let x = -total / 2;
  const parts: Part[] = [];
  for (const q of secs) {
    const cx = x + q.w / 2;
    x += q.w;
    if (!q.bowl) {
      parts.push(b(cx, y0 + rim / 2, 0, q.w, rim, d, c, { bevel: 0.004, ...o }));
      if (q.drain)
        for (let i = -3; i <= 3; i++)
          parts.push(
            b(cx + i * 0.045, y0 + rim + 0.001, 0.02, 0.008, 0.002, d * 0.7, BOWL, { detail: 1 }),
          );
      continue;
    }
    parts.push(
      b(cx, y0 + rim / 2, -d / 2 + backM / 2, q.w, rim, backM, c, { bevel: 0.004, ...o }),
      b(cx, y0 + rim / 2, d / 2 - frontM / 2, q.w, rim, frontM, c, { bevel: 0.004, ...o }),
      b(cx, y0 + floor / 2, zc, q.w, floor, z1 - z0, inner, o),
      cy(cx, y0 + floor + 0.002, zc, 0.07, 0.004, CHROME), // waste ring
      cy(cx, y0 + floor + 0.0042, zc, 0.045, 0.004, BLACK),
      b(cx, y0 + rim - 0.012, z0 + 0.003, 0.05, 0.012, 0.004, BLACK, { detail: 2 }), // overflow slot
    );
  }
  return { parts, total };
}

type Spec = {
  label: string;
  tags: string;
  tapStyle: TapStyle;
  black?: boolean;
  /** Tap position: x from the centre, z measured from the back edge. */
  tapX: number;
  tapZ?: number;
  extra?: Part[];
  /** Stands on legs: not perched. */
  onFloor?: true;
} & Basin;

const fit = (parts: Part[]) =>
  Math.round(Math.max(...parts.map((p) => p.p[1] + p.s[1] / 2)) * 1000) / 1000;

const sink = (s: Spec): Def => {
  const { parts, total } = basin(s);
  const top = (s.y0 ?? 0) + (s.rim ?? RIM);
  const t = tap(s.tapX, top, -s.d / 2 + (s.tapZ ?? 0.04), s.tapStyle, s.black);
  const all = [...parts, ...t, ...(s.extra ?? [])];
  return kdef(CAT, s.label, total, s.d, fit(all), all, s.tags, s.onFloor ? {} : { perch: true });
};

const steel = { c: STEEL, inner: BOWL, backM: 0.07, frontM: 0.05 };

// Round bar sink: a rim disc with a darker disc sunk into it, a waste and a small black gooseneck at the back.
const barSink: Part[] = [
  cy(0, 0.015, 0, 0.45, 0.03, '#2a2b2e', { bevel: 0.004, tex: 'stone', rough: 0.5 }),
  cy(0, 0.0305, 0, 0.37, 0.002, '#17181a'),
  cy(0, 0.0312, 0, 0.3, 0.0008, '#1d1e21'),
  cy(0, 0.0318, 0.02, 0.06, 0.001, CHROME),
  cy(0, 0.0324, 0.02, 0.04, 0.001, BLACK),
  ...tap(0, 0.03, -0.17, 'gooseneck', true),
];

// Utility sink: a deep white basin on four steel legs with a shelf, a back lip and a mixer tap.
const UT = { y0: 0.62, rim: 0.24 };
const utilityLegs: Part[] = [
  ...[-1, 1].flatMap((sx) =>
    [-1, 1].map((sz) => b(sx * 0.27, 0.31, sz * 0.215, 0.035, 0.62, 0.035, DSTEEL)),
  ),
  ...[-1, 1].flatMap((s) => [
    b(0, 0.6, s * 0.215, 0.5, 0.03, 0.03, DSTEEL),
    b(s * 0.27, 0.6, 0, 0.03, 0.03, 0.4, DSTEEL),
  ]),
  b(0, 0.15, 0, 0.52, 0.02, 0.42, STEEL), // lower shelf
  ...[-0.15, -0.05, 0.05, 0.15].map((z) =>
    b(0, 0.162, z, 0.5, 0.004, 0.012, DSTEEL, { detail: 1 }),
  ),
];

export const KITCHEN_SINKS: Record<string, Def> = {
  kt_sink_steel_drainer: sink({
    ...steel,
    label: 'Stainless sink, single bowl with drainer, 80 cm',
    tags: `${TAGS} stainless steel drainer`,
    secs: [{ w: 0.02 }, { w: 0.38, bowl: true }, { w: 0.4, drain: true }],
    d: 0.5,
    tapStyle: 'mixer',
    tapX: -0.06,
  }),
  kt_sink_steel_double: sink({
    ...steel,
    label: 'Stainless sink, double bowl, 86 cm',
    tags: `${TAGS} stainless steel double two bowls`,
    secs: [{ w: 0.03 }, { w: 0.37, bowl: true }, { w: 0.05 }, { w: 0.37, bowl: true }, { w: 0.04 }],
    d: 0.5,
    tapStyle: 'pullout',
    tapX: 0.0,
  }),
  kt_sink_steel_single: sink({
    ...steel,
    label: 'Stainless sink, single bowl, 60 cm',
    tags: `${TAGS} stainless steel single bowl`,
    secs: [{ w: 0.03 }, { w: 0.54, bowl: true }, { w: 0.03 }],
    d: 0.5,
    tapStyle: 'mixer',
    tapX: 0,
  }),
  kt_sink_belfast: sink({
    label: 'Belfast butler sink, ceramic, 60 cm',
    tags: `${TAGS} belfast butler ceramic white farmhouse apron`,
    secs: [{ w: 0.04 }, { w: 0.52, bowl: true }, { w: 0.04 }],
    d: 0.46,
    rim: 0.22,
    floor: 0.05,
    backM: 0.06,
    frontM: 0.05,
    c: '#f4f3ef',
    inner: '#dcd9d2',
    o: CERAMIC,
    tapStyle: 'bridge',
    tapX: 0,
    tapZ: 0.03,
  }),
  kt_sink_ceramic_dropin: sink({
    label: 'White ceramic drop-in sink, 60 cm',
    tags: `${TAGS} ceramic white porcelain drop-in`,
    secs: [{ w: 0.05 }, { w: 0.5, bowl: true }, { w: 0.05 }],
    d: 0.5,
    backM: 0.09,
    frontM: 0.06,
    c: '#f4f3ef',
    inner: '#e4e1da',
    o: CERAMIC,
    tapStyle: 'mixer',
    tapX: 0,
    tapZ: 0.045,
    extra: [
      cy(0.2, 0.0375, -0.205, 0.03, 0.015, CHROME),
      cy(0.2, 0.0525, -0.205, 0.016, 0.015, '#f4f3ef', CERAMIC),
    ], // soap dispenser
  }),
  kt_sink_bar_round: kdef(
    CAT,
    'Round bar sink, black composite, 45 cm',
    0.45,
    0.45,
    fit(barSink),
    barSink,
    `${TAGS} bar round black composite granite small`,
    { perch: true },
  ),
  kt_sink_utility: sink({
    label: 'Utility sink on legs, laundry',
    tags: `${TAGS} utility laundry garage deep legs cabinet`,
    secs: [{ w: 0.03 }, { w: 0.54, bowl: true }, { w: 0.03 }],
    d: 0.5,
    ...UT,
    floor: 0.04,
    backM: 0.07,
    frontM: 0.05,
    c: '#f0efec',
    inner: '#dad8d2',
    tapStyle: 'mixer',
    tapX: 0,
    tapZ: 0.05,
    onFloor: true,
    extra: [...utilityLegs, b(0, 0.9, -0.235, 0.6, 0.08, 0.02, '#f0efec')],
  }),
};

/** A tap on its own: the same tap the sinks carry, standing on y = 0. */
const lone = (label: string, style: TapStyle, tags: string, black = false): Def => {
  const parts = tap(-0.025, 0, -0.07, style, black);
  return kdef(CAT, label, 0.11, 0.2, fit(parts), parts, `tap faucet ${tags} kitchen`, {
    perch: true,
  });
};

export const KITCHEN_TAPS: Record<string, Def> = {
  kt_tap_mixer_chrome: lone('Mixer tap, chrome', 'mixer', 'mixer chrome bathroom'),
  kt_tap_gooseneck_black: lone('Gooseneck tap, black', 'gooseneck', 'gooseneck black bar', true),
  kt_tap_pullout_steel: lone('Pull-out spray tap, steel', 'pullout', 'pull-out spray steel'),
};
