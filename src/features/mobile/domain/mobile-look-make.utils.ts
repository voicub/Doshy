import { hslToRgb, luminance, toHex, type Rgb } from '@/core/lib/theme-color.utils';
import {
  BACKGROUND_KINDS,
  CARD_STYLES,
  CORNERS,
  FONT_FAMILIES,
  HERO_STYLES,
  ICON_STYLES,
  NAV_KINDS,
  NUMERALS,
  cleanLook,
  type LookPalette,
  type LookSpec,
  type MobileLook,
} from './mobile-look.model';
import { cardAlpha, fixPalette, inkFor, rgbOf } from './mobile-look-contrast.utils';
import { resolveLook, type ResolvedLook } from './mobile-look-resolve.utils';

/** Looks made from other looks, always readable (WCAG AA): "Surprise me", "Mix" and "Fix contrast" in the Look studio. Pure and deterministic (same seed, same look). */

/** mulberry32: a tiny seeded generator, so a surprise can be reproduced and tested. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hsl = (h: number, s: number, l: number): string =>
  toHex(hslToRgb(((h % 360) + 360) % 360, s, l));
const NICE_BACKGROUNDS = BACKGROUND_KINDS.filter((k) => k !== 'photo' && k !== 'weather');

/** The same look with its palette repaired where a check fails (text, accents, ink move; backgrounds stay). Unchanged when it already passes. */
export function fixLookContrast(look: MobileLook): MobileLook {
  const r = resolveLook(look, null, 'high');
  const fixed = fixPalette(r.palette, cardAlpha(r.card.style, r.card.tint));
  const changed: Partial<LookPalette> = {};
  for (const k of Object.keys(fixed) as (keyof LookPalette)[])
    if (fixed[k] !== r.palette[k]) changed[k] = fixed[k];
  return Object.keys(changed).length ? { ...look, palette: { ...look.palette, ...changed } } : look;
}

/** A new look from a seed: a hue, a mood (mostly dark), random structure; its colours are repaired so every readability check passes. */
export function randomLook(seed: number): MobileLook {
  const rnd = rng(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)];
  const int = (lo: number, hi: number) => Math.round(lo + rnd() * (hi - lo));
  const hue = rnd() * 360;
  const dark = rnd() < 0.8;
  const sat = 0.4 + rnd() * 0.4;
  const [l1, l2, l3] = dark ? [0.05, 0.09, 0.15] : [0.97, 0.93, 0.89];
  const accent: Rgb = hslToRgb((hue + 150 + rnd() * 60) % 360, 0.85, dark ? 0.62 : 0.35);
  const palette: LookPalette = {
    bg1: hsl(hue, sat, l1),
    bg2: hsl(hue + 25, sat, l2),
    bg3: hsl(hue + 50, sat * 0.9, l3),
    accent: toHex(accent),
    accent2: hsl(hue + 60 + rnd() * 60, 0.8, dark ? 0.66 : 0.38),
    text: hsl(hue, 0.2, dark ? 0.95 : 0.1),
    ink: toHex(inkFor(accent)),
  };
  const spec: LookSpec = {
    palette,
    background: {
      kind: pick(NICE_BACKGROUNDS),
      angle: int(0, 360),
      speed: int(10, 60),
      intensity: int(45, 90),
      seed: int(0, 999999),
    },
    card: {
      style: pick(CARD_STYLES),
      blur: int(8, 30),
      border: int(0, 2),
      shadow: int(10, 70),
      tint: int(20, 70),
    },
    shape: { radius: int(6, 32), corners: pick(CORNERS) },
    type: {
      family: pick(FONT_FAMILIES),
      scale: 1,
      weight: pick([400, 500, 600, 700]),
      numerals: pick(NUMERALS),
    },
    fx: {
      glow: int(0, 70),
      grain: int(0, 25),
      scanlines: rnd() < 0.15,
      parallax: rnd() < 0.5,
      cursorLight: rnd() < 0.4,
    },
    icons: { style: pick(ICON_STYLES), size: 1 },
    nav: { kind: pick(NAV_KINDS), labels: rnd() < 0.7, position: 'bottom' },
    hero: { style: pick(HERO_STYLES), greeting: rnd() < 0.8 },
  };
  if (spec.nav.kind === 'top') spec.nav.position = 'top';
  const look = cleanLook({ preset: 'aurora', ...spec }) as MobileLook;
  return fixLookContrast(look);
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mixHex = (a: string, b: string, t: number): string => {
  const [x, y] = [rgbOf(a), rgbOf(b)];
  return toHex([0, 1, 2].map((i) => Math.round(lerp(x[i], y[i], t))) as unknown as Rgb);
};

/**
 * A blend of two looks, `t` 0 = `a`, 1 = `b`: colours and numbers are interpolated; choices (style, font, corners...) come from whichever look is nearer, except the
 * card style and the navigation, which come from the other one so the result is a real mix. Readable by construction.
 */
export function mixLooks(
  a: MobileLook | undefined,
  b: MobileLook | undefined,
  t = 0.5,
): MobileLook {
  const [ra, rb]: ResolvedLook[] = [resolveLook(a, null, 'high'), resolveLook(b, null, 'high')];
  const near = t < 0.5 ? ra : rb;
  const far = t < 0.5 ? rb : ra;
  const m = (x: number, y: number) => Math.round(lerp(x, y, t) * 100) / 100;
  const palette = Object.fromEntries(
    (Object.keys(ra.palette) as (keyof LookPalette)[]).map((k) => [
      k,
      mixHex(ra.palette[k], rb.palette[k], t),
    ]),
  ) as LookPalette;
  // a paper-like card (strong light veil) only reads on a light page; otherwise the card style stays the nearer look's
  const farStyleFits = cardAlpha(far.card.style, 50) < 0.3 || luminance(rgbOf(palette.bg2)) > 0.35;
  const spec: LookSpec = {
    palette,
    background: {
      kind: near.background.kind,
      angle: Math.round(m(ra.background.angle, rb.background.angle)),
      speed: Math.round(m(ra.background.speed, rb.background.speed)),
      intensity: Math.round(m(ra.background.intensity, rb.background.intensity)),
      seed: near.background.seed,
    },
    card: {
      style: farStyleFits ? far.card.style : near.card.style,
      blur: Math.round(m(ra.card.blur, rb.card.blur)),
      border: Math.round(m(ra.card.border, rb.card.border)),
      shadow: Math.round(m(ra.card.shadow, rb.card.shadow)),
      tint: Math.round(m(ra.card.tint, rb.card.tint)),
    },
    shape: { radius: Math.round(m(ra.shape.radius, rb.shape.radius)), corners: near.shape.corners },
    type: {
      family: near.type.family,
      scale: m(ra.type.scale, rb.type.scale),
      weight: Math.round(m(ra.type.weight, rb.type.weight)),
      numerals: near.type.numerals,
    },
    fx: {
      glow: Math.round(m(ra.fx.glow, rb.fx.glow)),
      grain: Math.round(m(ra.fx.grain, rb.fx.grain)),
      scanlines: near.fx.scanlines,
      parallax: near.fx.parallax,
      cursorLight: near.fx.cursorLight,
    },
    icons: { style: near.icons.style, size: m(ra.icons.size, rb.icons.size) },
    nav: { ...far.nav },
    hero: { ...near.hero },
  };
  return fixLookContrast(cleanLook({ preset: near.preset, ...spec }) as MobileLook);
}
