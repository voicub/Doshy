import { hslToRgb, parseHex, toHex } from '@/core/lib/theme-color.utils';
import { ensureContrast } from '@/features/lovelace/domain/look.adapter';

// Colours for slices, bars and cells: a palette made from the Look's two accent hues (never a fixed rainbow), a blend of two colours, and the pick of one slice's colour. Pure.

export type Hsl = { h: number; s: number; l: number };

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `#rgb` or `#rrggbb` as hue 0..360, saturation and lightness 0..1; null for anything else (a CSS variable, a name). */
export function hexToHsl(hex: string): Hsl | null {
  const m = HEX_RE.exec(hex.trim());
  if (!m) return null;
  const t = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(t.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

const round = (n: number, p = 1): number => Math.round(n * 10 ** p) / 10 ** p;
export const hslCss = (c: Hsl): string =>
  `hsl(${round(((c.h % 360) + 360) % 360)} ${round(c.s * 100)}% ${round(c.l * 100)}%)`;

const FALLBACK: Hsl = { h: 210, s: 0.7, l: 0.55 };
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

export type PaletteMode = 'look' | 'mono';

/**
 * `n` distinct colours. The first is the accent, the second the second accent, the rest walk the hue wheel from the accent with saturation and lightness blended between the two
 * accents (so a calm look gives a calm palette). `mono`: lightness steps of the accent alone. Colours that are not hex (a theme variable) fall back to a neutral blue family.
 */
export function paletteColors(
  accent: string,
  accent2: string,
  n: number,
  mode: PaletteMode = 'look',
): string[] {
  const count = Math.max(0, Math.min(64, Math.floor(n)));
  if (!count) return [];
  const a = hexToHsl(accent) ?? FALLBACK;
  const b = hexToHsl(accent2) ?? { ...FALLBACK, h: 330 };
  if (mode === 'mono') {
    return Array.from({ length: count }, (_, i) =>
      hslCss({
        h: a.h,
        s: clamp01(a.s),
        l: clamp01(count === 1 ? a.l : 0.72 - (0.42 * i) / (count - 1)),
      }),
    );
  }
  const s = clamp01((a.s + b.s) / 2 + 0.05);
  const l = clamp01((a.l + b.l) / 2);
  return Array.from({ length: count }, (_, i) => {
    if (i === 0) return hslCss(a.s < 0.08 ? { ...a, s: 0.6 } : a);
    if (i === 1 && count <= 3) return hslCss(b);
    const h = count <= 3 ? a.h + 180 + (b.h - a.h) / 2 : a.h + (360 * i) / count;
    return hslCss({ h, s, l: clamp01(l + (i % 2 ? -0.04 : 0.06)) });
  });
}

/** The same hue family lighter (positive `by`) or darker (negative), for the outer ring of a sunburst. */
export function shade(color: string, by: number): string {
  return `color-mix(in srgb, ${color} ${Math.round((1 - Math.abs(by)) * 100)}%, ${by >= 0 ? 'white' : 'black'})`;
}

/** `a` and `b` blended, `t` 0..1 of `b` (CSS `color-mix`, so any CSS colour or variable works). */
export const blend = (a: string, b: string, t: number): string =>
  `color-mix(in srgb, ${b} ${Math.round(clamp01(t) * 100)}%, ${a})`;

const HSL_RE = /^hsl\(([\d.]+) ([\d.]+)% ([\d.]+)%\)$/;
/** The look that follows Home Assistant has no rainbow: a hue walk from two saturated accents (Home Assistant's own are) is toned down to `maxSat` and moved along its lightness until it holds 3:1 on the card surface. The first colour (the accent itself) is kept as it is. */
export function calmPalette(colors: readonly string[], surface: string, maxSat = 0.58): string[] {
  const bg = parseHex(surface);
  if (!bg) return [...colors];
  return colors.map((c, i) => {
    const m = HSL_RE.exec(c);
    if (!m || i === 0) return c;
    const rgb = hslToRgb(Number(m[1]), Math.min(Number(m[2]) / 100, maxSat), Number(m[3]) / 100);
    return toHex(ensureContrast(rgb, [bg], 3));
  });
}
