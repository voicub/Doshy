// The colours of the sky behind the 3D scene (src/features/sky/presentation/sky-backdrop.tsx): from the sun's height, the daylight, the weather, the moon and the theme to a three-stop
// gradient (zenith, middle, horizon), a warm horizon band, the sun and moon glows, the star and cloud strength. Pure and allocation-free when given an `out`: the renderer
// calls it every frame it draws. Colours are sRGB 0..1; the renderer converts them to its working space.

export type Rgb = [number, number, number];

export type SkyInput = {
  /** degrees above the horizon, negative below (the sun the scene shows: the real one or a preset's) */
  sunElevation: number;
  /** 0 night .. 1 day (src/features/sky/domain/sky.utils.ts daylightOf), damped by the scene */
  daylight: number;
  cloud: number;
  rain: number;
  snow: number;
  fog: number;
  /** degrees above the horizon of the real moon (-90 when unknown) */
  moonElevation: number;
  /** 0..1 lit share of the moon */
  moonIllumination: number;
  /** the light theme lifts the night a little so the sky never reads as a black hole behind light panels */
  light: boolean;
};

export type SkyLook = {
  zenith: Rgb;
  mid: Rgb;
  horizon: Rgb;
  /** the band of colour along the horizon at sunrise, sunset and the twilights, strongest toward the sun's side */
  glow: Rgb;
  glowAmount: number;
  sunGlow: Rgb;
  /** 0..1 halo around the sun */
  sunGlowAmount: number;
  /** 0..1 the sun's own disc: a clear sky only */
  sunDisc: number;
  moonGlow: Rgb;
  /** 0..1 halo and disc of the moon: only while it is up, bright and the sky is dark and clear enough */
  moonGlowAmount: number;
  /** 0..1 how much of the star field shows */
  stars: number;
  /** 0..1 cloud cover the cloud layer draws */
  cloudCover: number;
  cloudLit: Rgb;
  cloudShade: Rgb;
};

export const makeSkyLook = (): SkyLook => ({
  zenith: [0, 0, 0],
  mid: [0, 0, 0],
  horizon: [0, 0, 0],
  glow: [0, 0, 0],
  glowAmount: 0,
  sunGlow: [1, 1, 1],
  sunGlowAmount: 0,
  sunDisc: 0,
  moonGlow: [0.8, 0.88, 1],
  moonGlowAmount: 0,
  stars: 0,
  cloudCover: 0,
  cloudLit: [1, 1, 1],
  cloudShade: [0.5, 0.5, 0.5],
});

const hex = (h: string): Rgb => [
  parseInt(h.slice(1, 3), 16) / 255,
  parseInt(h.slice(3, 5), 16) / 255,
  parseInt(h.slice(5, 7), 16) / 255,
];
const clamp01 = (x: number): number => (x > 0 ? (x < 1 ? x : 1) : 0); // NaN gives 0
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lum = (c: Rgb): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** out = a + (b - a) t, channel by channel (out may be a). */
function mix(out: Rgb, a: Rgb, b: Rgb, t: number): Rgb {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
  return out;
}

type Stop = { el: number; zenith: Rgb; mid: Rgb; horizon: Rgb; glow: Rgb; glowAmount: number };
const stop = (
  el: number,
  zenith: string,
  mid: string,
  horizon: string,
  glow: string,
  glowAmount: number,
): Stop => ({
  el,
  zenith: hex(zenith),
  mid: hex(mid),
  horizon: hex(horizon),
  glow: hex(glow),
  glowAmount,
});

/**
 * The clear sky by the sun's height, lowest first: astronomical dark (deep navy), nautical and civil twilight (blue into violet, a rose band), sunset and golden hour
 * (amber), then the day (deeper blue overhead, pale haze at the horizon). The zenith only ever gets brighter going up.
 */
const STOPS: readonly Stop[] = [
  stop(-20, '#060f2c', '#0e1b44', '#1b2f5c', '#1a2450', 0),
  stop(-14, '#091440', '#15295c', '#2b3f74', '#3a3a80', 0.06),
  stop(-10, '#0e1d52', '#243777', '#434a86', '#5a4a96', 0.28),
  stop(-6, '#1a2d6a', '#4a4f94', '#b0709a', '#e0707a', 0.6),
  stop(-2, '#28468f', '#6c76b4', '#f09a78', '#ff8a50', 0.85),
  stop(2, '#34589f', '#7d94c8', '#f6c08a', '#ffb060', 0.75),
  stop(7, '#3a6bb5', '#86aede', '#f0d6b8', '#ffc890', 0.38),
  stop(15, '#2f6fd0', '#6aa8f0', '#cfe2f2', '#ffe0b0', 0.08),
  stop(30, '#3574d6', '#62a2f0', '#c4dcf2', '#ffe8c8', 0),
];

const FOG_NIGHT = hex('#1a212d');
const FOG_DAY = hex('#bcc5ce');
const LIGHT_NIGHT = hex('#1f2e55'); // the light theme's night: a lighter navy, still plainly night
const SLATE = hex('#46515f');
const MILK = hex('#dfe5ec');
const CLOUD_WHITE = hex('#f6f7fa');
const CLOUD_NIGHT = hex('#2a3350');
const SUN_NOON = hex('#fff3d6');
const SUN_LOW = hex('#ffa860');
const MOON = hex('#cfe0ff');

/** The clear-sky stop for a sun height, written into `out` (the lower and upper stop blend smoothly). */
function clearSky(el: number, out: Stop): void {
  const last = STOPS.length - 1;
  const e = Math.min(STOPS[last].el, Math.max(STOPS[0].el, el));
  let i = 0;
  while (i < last - 1 && e > STOPS[i + 1].el) i++;
  const a = STOPS[i];
  const b = STOPS[i + 1];
  const t = smooth(a.el, b.el, e);
  mix(out.zenith, a.zenith, b.zenith, t);
  mix(out.mid, a.mid, b.mid, t);
  mix(out.horizon, a.horizon, b.horizon, t);
  mix(out.glow, a.glow, b.glow, t);
  out.glowAmount = a.glowAmount + (b.glowAmount - a.glowAmount) * t;
}

const TMP: Stop = {
  el: 0,
  zenith: [0, 0, 0],
  mid: [0, 0, 0],
  horizon: [0, 0, 0],
  glow: [0, 0, 0],
  glowAmount: 0,
};
const FOG_NOW: Rgb = [0, 0, 0];

const copy = (out: Rgb, a: Rgb): void => {
  out[0] = a[0];
  out[1] = a[1];
  out[2] = a[2];
};
/** The three gradient colours by index (a loop over them allocates nothing). */
const band = (o: SkyLook, n: number): Rgb => (n === 0 ? o.zenith : n === 1 ? o.mid : o.horizon);
/** c moves `t` of the way toward `target` scaled by `k`. */
function toward(c: Rgb, target: Rgb, k: number, t: number): void {
  c[0] += (target[0] * k - c[0]) * t;
  c[1] += (target[1] * k - c[1]) * t;
  c[2] += (target[2] * k - c[2]) * t;
}
/** Overcast takes the colour out of the sky, not the light: c moves `t` of the way toward a flat grey-blue of brightness `l * bright`. */
function flatten(c: Rgb, l: number, bright: number, t: number): void {
  c[0] += (l * bright * 0.93 - c[0]) * t;
  c[1] += (l * bright * 0.99 - c[1]) * t;
  c[2] += (l * bright * 1.06 - c[2]) * t;
}

/** The sky for the given conditions, written into `out` (and returned). Deterministic; every number finite and in range. */
export function skyLook(i: SkyInput, out: SkyLook = makeSkyLook()): SkyLook {
  const el = Number.isFinite(i.sunElevation) ? i.sunElevation : -30;
  const day = clamp01(i.daylight);
  const night = 1 - day;
  const cloud = clamp01(i.cloud);
  const rain = clamp01(i.rain);
  const snow = clamp01(i.snow);
  const fog = clamp01(i.fog);
  const lit = clamp01(i.moonIllumination);
  const moonUp = smooth(-2, 8, Number.isFinite(i.moonElevation) ? i.moonElevation : -90);

  clearSky(el, TMP);
  copy(out.zenith, TMP.zenith);
  copy(out.mid, TMP.mid);
  copy(out.horizon, TMP.horizon);
  copy(out.glow, TMP.glow);

  // the light theme lifts the night; a bright moon lifts and blues it
  const moonLight = night * moonUp * lit;
  const m = 0.5 * moonLight;
  const lMid = lum(out.mid);
  const lHorizon = lum(out.horizon);
  const lZenith = lum(out.zenith);
  const overcast = cloud * 0.85;
  const slateK = 0.3 + 0.7 * day;
  const milkK = 0.3 + 0.7 * day; // snow under a night sky still glimmers
  mix(FOG_NOW, FOG_NIGHT, FOG_DAY, day);
  for (let n = 0; n < 3; n++) {
    const c = band(out, n);
    if (i.light) toward(c, LIGHT_NIGHT, 1, 0.4 * night);
    c[0] += (c[0] * 0.2 + 0.02) * m;
    c[1] += (c[1] * 0.28 + 0.035) * m;
    c[2] += (c[2] * 0.4 + 0.07) * m;
    // overcast: flat grey-blue, a little darker overhead; rain and storm: dark slate; snow: milky; fog: the fog's colour (nothing else shows through it)
    flatten(c, n === 0 ? lZenith : n === 1 ? lMid : lHorizon, n === 0 ? 0.9 : 0.82, overcast);
    toward(c, SLATE, slateK, rain * 0.8);
    toward(c, MILK, milkK, snow * 0.85);
    toward(c, FOG_NOW, 1, fog * 0.95);
    c[0] = clamp01(c[0]);
    c[1] = clamp01(c[1]);
    c[2] = clamp01(c[2]);
  }

  // glows and stars: they only get through a thin sky
  const clear = (1 - cloud * 0.9) * (1 - rain) * (1 - snow * 0.8) * (1 - fog);
  out.glowAmount =
    TMP.glowAmount * (1 - cloud * 0.7) * (1 - rain * 0.6) * (1 - snow * 0.6) * (1 - fog);
  mix(out.sunGlow, SUN_NOON, SUN_LOW, 1 - smooth(0, 22, el));
  out.sunGlowAmount = smooth(-3, 4, el) * clear;
  out.sunDisc = smooth(-1, 3, el) * clear * clear;
  copy(out.moonGlow, MOON);
  out.moonGlowAmount = moonLight * clear;
  out.stars =
    smooth(-5, -16, el) *
    (1 - cloud) *
    (1 - cloud) *
    (1 - rain) *
    (1 - snow) *
    (1 - fog) *
    (1 - 0.7 * moonLight); // stars need a clear sky more than the sun does

  // the cloud layer: lit white by day (warm near the horizon at dusk), a dim blue at night; rain darkens it
  out.cloudCover = cloud;
  mix(out.cloudLit, CLOUD_NIGHT, CLOUD_WHITE, 0.2 + 0.8 * day);
  mix(out.cloudLit, out.cloudLit, out.glow, out.glowAmount * 0.55);
  const dark = 1 - 0.55 * rain;
  out.cloudLit[0] *= dark;
  out.cloudLit[1] *= dark;
  out.cloudLit[2] *= dark;
  toward(out.cloudLit, MILK, milkK, snow * 0.5);
  toward(out.cloudLit, FOG_NOW, 1, fog * 0.9);
  out.cloudShade[0] = out.horizon[0] * 0.2 + out.cloudLit[0] * 0.48;
  out.cloudShade[1] = out.horizon[1] * 0.2 + out.cloudLit[1] * 0.512;
  out.cloudShade[2] = out.horizon[2] * 0.2 + out.cloudLit[2] * 0.576;
  toward(out.cloudShade, FOG_NOW, 1, fog * 0.9);
  return out;
}

// The renderer tone-maps everything with ACES (three's ACESFilmicToneMapping, in the composer or on the screen), and ACES turns a saturated blue into a pale one. The sky is meant to be
// seen as authored, so the shader draws the colour that ACES maps back to it: the exact inverse of the matrices and the fit three uses.
type Mat3 = readonly [number, number, number, number, number, number, number, number, number];
const ACES_IN: Mat3 = [
  0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777,
];
const ACES_OUT: Mat3 = [
  1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602,
];
const ACES_GAIN = 1 / 0.6; // three scales the colour by exposure / 0.6 first

function invert(m: Mat3): Mat3 {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = f * g - d * i;
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [
    A / det,
    (c * h - b * i) / det,
    (b * f - c * e) / det,
    B / det,
    (a * i - c * g) / det,
    (c * d - a * f) / det,
    C / det,
    (b * g - a * h) / det,
    (a * e - b * d) / det,
  ];
}
const ACES_IN_INV = invert(ACES_IN);
const ACES_OUT_INV = invert(ACES_OUT);

function apply(m: Mat3, c: Rgb): void {
  const [r, g, b] = c;
  c[0] = m[0] * r + m[1] * g + m[2] * b;
  c[1] = m[3] * r + m[4] * g + m[5] * b;
  c[2] = m[6] * r + m[7] * g + m[8] * b;
}
const fit = (v: number): number =>
  (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
/** Inverse of `fit` (the root of the quadratic that stays positive), for a result below 1. */
function unfit(y: number): number {
  const t = Math.min(0.985, Math.max(0, y));
  const a = 0.983729 * t - 1;
  const b = 0.432951 * t - 0.0245786;
  const c = 0.238081 * t + 0.000090537;
  return (-b - Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
}

/** three's ACES filmic tone map of a linear colour (exposure 1), written into `out` (which may be `c`). */
export function acesFilmic(c: Rgb, out: Rgb = [0, 0, 0]): Rgb {
  out[0] = c[0] * ACES_GAIN;
  out[1] = c[1] * ACES_GAIN;
  out[2] = c[2] * ACES_GAIN;
  apply(ACES_IN, out);
  out[0] = clamp01(fit(Math.max(0, out[0])));
  out[1] = clamp01(fit(Math.max(0, out[1])));
  out[2] = clamp01(fit(Math.max(0, out[2])));
  apply(ACES_OUT, out);
  out[0] = clamp01(out[0]);
  out[1] = clamp01(out[1]);
  out[2] = clamp01(out[2]);
  return out;
}

/** The linear colour that `acesFilmic` maps to `c` (a colour ACES cannot reach, such as a very saturated blue, comes back as the nearest it can); written into `out` (which may be `c`). */
export function inverseAces(c: Rgb, out: Rgb = [0, 0, 0]): Rgb {
  out[0] = c[0];
  out[1] = c[1];
  out[2] = c[2];
  apply(ACES_OUT_INV, out);
  out[0] = unfit(out[0]);
  out[1] = unfit(out[1]);
  out[2] = unfit(out[2]);
  apply(ACES_IN_INV, out);
  out[0] = Math.max(0, out[0] / ACES_GAIN);
  out[1] = Math.max(0, out[1] / ACES_GAIN);
  out[2] = Math.max(0, out[2] / ACES_GAIN);
  return out;
}
