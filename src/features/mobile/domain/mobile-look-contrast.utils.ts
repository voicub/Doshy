import {
  blend,
  contrast,
  hslToRgb,
  parseHex,
  readableInk,
  toHex,
  type Rgb,
} from '@/core/lib/theme-color.utils';
import type { CardStyle, LookPalette, LookSpec } from './mobile-look.model';

/**
 * Readability of a look (WCAG 2.2 AA), in plain node: the checks the configurator warns with, the repair behind "Fix contrast", and the colour steps the presets, the
 * random look and the light/dark adaptation are all built from. A card surface is the page colour with a white veil over it (`cardAlpha`); the viewer paints the same
 * veil from `--ml-card-a`, so what is checked here is what is drawn. Pure.
 */

/** Secondary text is the text colour at this opacity; it must stay readable too (`--ml-dim-a`). */
export const DIM_ALPHA = 0.8;
export const WHITE: Rgb = [255, 255, 255];
const INK_DARK: Rgb = [0, 0, 0];

/** The white veil that makes a card's surface, 0..1, from its style and tint (0..100). Outline cards have none. */
const VEIL: Record<CardStyle, readonly [base: number, perTint: number]> = {
  glass: [0.06, 0.0014],
  solid: [0.1, 0.002],
  outline: [0, 0],
  neon: [0.04, 0.0006],
  neumorph: [0.05, 0.0008],
  brutal: [0.6, 0.003],
  paper: [0.6, 0.003],
  holo: [0.08, 0.001],
};
export const cardAlpha = (style: CardStyle, tint: number): number => {
  const [base, per] = VEIL[style];
  return Math.round((base + per * tint) * 1000) / 1000;
};

export const rgbOf = (hex: string): Rgb => parseHex(hex) ?? [0, 0, 0];

export function rgbToHsl([r, g, b]: Rgb): [number, number, number] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = d / (1 - Math.abs(2 * l - 1));
  const h =
    max === rn
      ? ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60
      : max === gn
        ? ((bn - rn) / d + 2) * 60
        : ((rn - gn) / d + 4) * 60;
  return [h, s, l];
}

const worst = (fg: Rgb, bgs: readonly Rgb[]): number =>
  Math.min(...bgs.map((b) => contrast(fg, b)));

/** The colour nearest to `fg` (same hue and saturation, moved in lightness) that reaches `min` contrast on every one of `bgs`; black or white when none does. */
export function ensureContrast(fg: Rgb, bgs: readonly Rgb[], min: number): Rgb {
  if (worst(fg, bgs) >= min) return fg;
  const [h, s, l] = rgbToHsl(fg);
  for (let step = 1; step <= 100; step++) {
    for (const dir of [1, -1]) {
      const l2 = l + (dir * step) / 100;
      if (l2 < 0 || l2 > 1) continue;
      const c = hslToRgb(h, s, l2);
      if (worst(c, bgs) >= min) return c;
    }
  }
  return worst([0, 0, 0], bgs) >= worst(WHITE, bgs) ? [0, 0, 0] : WHITE;
}

/** The surfaces text sits on: each background stop, and each stop under the card veil. */
export function surfaces(p: LookPalette, alpha: number): { page: Rgb[]; card: Rgb[] } {
  const page = [p.bg1, p.bg2, p.bg3].map(rgbOf);
  return { page, card: page.map((b) => blend(WHITE, alpha, b)) };
}

export type ContrastCheck = {
  id:
    | 'text-page'
    | 'text-card'
    | 'dim-card'
    | 'accent-card'
    | 'accent-page'
    | 'ink-accent'
    | 'accent2';
  /** what it checks, in plain words */ label: string;
  ratio: number;
  /** the least this must reach (WCAG AA: 4.5 for text, 3 for graphics) */ min: number;
  ok: boolean;
};

const dimOf = (text: Rgb, over: Rgb): Rgb => blend(text, DIM_ALPHA, over);

/** Every readability check of a (resolved) look, worst case over the three background stops. */
export const contrastReport = (look: Pick<LookSpec, 'palette' | 'card'>): ContrastCheck[] =>
  reportFor(look.palette, cardAlpha(look.card.style, look.card.tint));

function reportFor(p: LookPalette, alpha: number): ContrastCheck[] {
  const { page, card } = surfaces(p, alpha);
  const [text, accent, accent2, ink] = [p.text, p.accent, p.accent2, p.ink].map(rgbOf);
  const row = (
    id: ContrastCheck['id'],
    label: string,
    ratio: number,
    min: number,
  ): ContrastCheck => ({
    id,
    label,
    ratio: Math.round(ratio * 100) / 100,
    min,
    ok: ratio >= min,
  });
  return [
    row('text-page', 'Text on the page background', worst(text, page), 4.5),
    row('text-card', 'Text on cards', worst(text, card), 4.5),
    row(
      'dim-card',
      'Soft text on cards',
      Math.min(...card.map((c) => contrast(dimOf(text, c), c))),
      4.5,
    ),
    row('accent-card', 'Accent colour on cards', worst(accent, card), 4.5),
    row('accent-page', 'Accent colour on the page background', worst(accent, page), 4.5),
    row('ink-accent', 'Text on accent buttons', contrast(ink, accent), 4.5),
    row('accent2', 'Second accent against the page', worst(accent2, [...page, ...card]), 3),
  ];
}

export const contrastOk = (look: Pick<LookSpec, 'palette' | 'card'>): boolean =>
  contrastReport(look).every((c) => c.ok);

/** The colours of a palette moved just enough for every check to pass (text, accents, ink; backgrounds stay). May fail when the backgrounds and the card veil leave no room. */
function repairColours(p: LookPalette, alpha: number): LookPalette {
  const { page, card } = surfaces(p, alpha);
  const all = [...page, ...card];
  // the soft text is the text at DIM_ALPHA over the surface, so the text itself needs a little more than 4.5
  let text = ensureContrast(rgbOf(p.text), all, 4.5);
  for (let i = 0; i < 30 && card.some((c) => contrast(dimOf(text, c), c) < 4.5); i++)
    text = ensureContrast(text, all, worst(text, all) + 0.5);
  const accent = ensureContrast(rgbOf(p.accent), all, 4.5);
  const accent2 = ensureContrast(rgbOf(p.accent2), all, 3);
  const ink = ensureContrast(rgbOf(p.ink), [accent], 4.5);
  return {
    ...p,
    text: toHex(text),
    accent: toHex(accent),
    accent2: toHex(accent2),
    ink: toHex(ink),
  };
}

/**
 * A palette repaired so every check passes. Text, accents and ink move first and the backgrounds stay the person's choice; when that cannot work (a strong light card
 * veil over a dark page leaves no text colour for both) the backgrounds are re-lit too, light first when the veil is strong.
 */
export function fixPalette(p: LookPalette, alpha: number): LookPalette {
  const tries = [p, adaptPalette(p, alpha >= 0.3, alpha), adaptPalette(p, alpha < 0.3, alpha)];
  let last = p;
  for (const t of tries) {
    last = repairColours(t, alpha);
    if (reportFor(last, alpha).every((c) => c.ok)) return last;
  }
  return last;
}

/** The palette of the other scheme with the same hues: backgrounds re-lit, text flipped, accents moved until they read (AA). */
export function adaptPalette(p: LookPalette, toLight: boolean, alpha: number): LookPalette {
  const bgOf = (hex: string): Rgb => {
    const [h, s, l] = rgbToHsl(rgbOf(hex));
    return toLight
      ? hslToRgb(h, Math.min(s, 0.55), 0.965 - l * 0.3)
      : hslToRgb(
          h,
          Math.min(s, 0.6),
          Math.min(0.22 - alpha * 0.4, Math.max(0.03, 0.05 + (1 - l) * 1.3)),
        );
  };
  const [bg1, bg2, bg3] = [p.bg1, p.bg2, p.bg3].map(bgOf);
  const hue = rgbToHsl(bg1)[0];
  const moved = { ...p, bg1: toHex(bg1), bg2: toHex(bg2), bg3: toHex(bg3) };
  const { page, card } = surfaces(moved, alpha);
  const all = [...page, ...card];
  const accentOf = (hex: string, min: number): Rgb => {
    const [h, s, l] = rgbToHsl(rgbOf(hex));
    const l2 = toLight ? Math.min(l, 0.4) : Math.max(l, 0.62);
    return ensureContrast(hslToRgb(h, Math.min(s, 0.95), l2), all, min);
  };
  const text = ensureContrast(hslToRgb(hue, 0.3, toLight ? 0.1 : 0.95), all, 7);
  const accent = accentOf(p.accent, 4.5);
  return repairColours(
    {
      ...moved,
      accent: toHex(accent),
      accent2: toHex(accentOf(p.accent2, 3)),
      text: toHex(text),
      ink: toHex(inkFor(accent)),
    },
    alpha,
  );
}

/** The ink for an accent-filled button: near-black or white, whichever reads better. */
export const inkFor = (accent: Rgb): Rgb => readableInk(accent, INK_DARK, WHITE);
