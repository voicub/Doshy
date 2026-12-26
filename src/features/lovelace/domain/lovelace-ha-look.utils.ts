import {
  blend,
  contrast,
  readableInk,
  toChannels,
  toHex,
  parseHex,
  type Rgb,
} from '@/core/lib/theme-color.utils';
import { ensureContrast } from '@/features/lovelace/domain/look.adapter';

// The `ha` look ("Follow Home Assistant"): every colour of a card comes from the CSS variables of the Home Assistant theme the card is shown in. The browser resolves each
// token (presentation/ha-theme.runtime.ts reads the computed value of `--primary-text-color` and friends); this module turns the resolved colours into the `--ml-*` and `--dc-*`
// custom properties the card stylesheets read, and repairs the few that would not read on the card surface (WCAG 2.2 AA: text 4.5:1, icons, lines and fills 3:1). Pure.

export const HA_LOOK = 'ha';
export const HA_LOOK_LABEL = 'Follow Home Assistant';

export type HaToken =
  | 'card'
  | 'page'
  | 'fill'
  | 'text'
  | 'text2'
  | 'primary'
  | 'accent'
  | 'ok'
  | 'warn'
  | 'bad'
  | 'heat'
  | 'cool';
/** A colour as the browser resolves it: opaque channels plus an alpha (a translucent card surface is laid over the page colour). */
export type HaColor = { rgb: Rgb; a: number };
export type HaColors = Record<HaToken, HaColor>;

/** For each token: the Home Assistant variables that can define it (first one that holds a colour wins) and the default dark and light theme's value. */
export const HA_TOKENS: Record<HaToken, { vars: readonly string[]; dark: string; light: string }> =
  {
    card: {
      vars: ['--ha-card-background', '--card-background-color'],
      dark: '#1c1c1c',
      light: '#ffffff',
    },
    page: { vars: ['--primary-background-color'], dark: '#111111', light: '#fafafa' },
    fill: { vars: ['--secondary-background-color'], dark: '#282828', light: '#e5e5e5' },
    text: { vars: ['--primary-text-color'], dark: '#e1e1e1', light: '#212121' },
    text2: { vars: ['--secondary-text-color'], dark: '#9b9b9b', light: '#727272' },
    primary: { vars: ['--primary-color'], dark: '#03a9f4', light: '#03a9f4' },
    accent: { vars: ['--accent-color'], dark: '#ff9800', light: '#ff9800' },
    ok: { vars: ['--success-color'], dark: '#43a047', light: '#43a047' },
    warn: { vars: ['--warning-color'], dark: '#ffa600', light: '#ffa600' },
    bad: { vars: ['--error-color'], dark: '#db4437', light: '#db4437' },
    heat: { vars: ['--state-climate-heat-color'], dark: '#ff8100', light: '#ff8100' },
    cool: { vars: ['--state-climate-cool-color'], dark: '#2b9af9', light: '#2b9af9' },
  };
export const HA_TOKEN_NAMES = Object.keys(HA_TOKENS) as HaToken[];

/** `rgb(1, 2, 3)`, `rgba(1,2,3,.5)`, `rgb(1 2 3 / 50%)`, `color(srgb .1 .2 .3 / .5)` or `#rgb`/`#rrggbb`/`#rrggbbaa` (what a browser reports for a computed colour); null for anything else. */
export function parseCssColor(text: string): HaColor | null {
  const s = text.trim().toLowerCase();
  const hex = /^#([0-9a-f]{8})$/.exec(s);
  if (hex) {
    const rgb = parseHex(`#${hex[1].slice(0, 6)}`);
    return rgb ? { rgb, a: parseInt(hex[1].slice(6), 16) / 255 } : null;
  }
  const plain = parseHex(s);
  if (plain) return { rgb: plain, a: 1 };
  const m = /^(rgba?|color)\(\s*(?:srgb\s+)?([^)]+)\)$/.exec(s);
  if (!m) return null;
  const [chan, alpha] = m[2].split('/');
  const nums = chan.split(/[\s,]+/).filter(Boolean);
  const aText = alpha?.trim() ?? (m[1] === 'rgb' || m[1] === 'color' ? undefined : nums[3]);
  if (nums.length < 3) return null;
  const scale = m[1] === 'color' ? 255 : 1;
  const rgb = nums.slice(0, 3).map((n) => Number.parseFloat(n) * scale);
  if (rgb.some((n) => !Number.isFinite(n))) return null;
  let a = aText === undefined ? 1 : Number.parseFloat(aText) / (aText.endsWith('%') ? 100 : 1);
  if (!Number.isFinite(a)) a = 1;
  const clamp = (n: number) => Math.min(255, Math.max(0, Math.round(n)));
  return { rgb: [clamp(rgb[0]), clamp(rgb[1]), clamp(rgb[2])], a: Math.min(1, Math.max(0, a)) };
}

/** Home Assistant's own dark or light theme, for a card with no browser to ask (tests) and for a card that forces a scheme. */
export function haDefaults(dark: boolean): HaColors {
  const out = {} as HaColors;
  for (const t of HA_TOKEN_NAMES)
    out[t] = parseCssColor(HA_TOKENS[t][dark ? 'dark' : 'light']) ?? { rgb: [0, 0, 0], a: 1 };
  return out;
}

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
const opaque = (c: HaColor, over: Rgb): Rgb => (c.a >= 1 ? c.rgb : blend(c.rgb, c.a, over));
/** Text drawn at this opacity is the "secondary" text of the cards (`.dc-sub`): it must read too. */
const DIM = 0.75;

/** The colour nearest to `fg` that reaches `min` on `bg` (graphics 3, text 4.5). */
const reach = (fg: Rgb, bg: Rgb, min: number): Rgb => ensureContrast(fg, [bg], min);
/** Text that stays readable on `bg` also at the secondary-text opacity. */
function readableText(fg: Rgb, bg: Rgb): Rgb {
  const base = reach(fg, bg, 4.5);
  return contrast(blend(base, DIM, bg), bg) >= 4.5 ? base : reach(fg, bg, 7);
}

/** How strong the cards draw muted text (axis labels, units, captions): the text colour at this opacity. */
const MUTED = 0.6;
/** The text colour pushed towards black or white until text drawn with it at `alpha` (muted text is the text colour at 60 %, 70 %...) still holds 4.5:1 on `bg`. */
function muteTint(fg: Rgb, bg: Rgb, alpha: number): Rgb {
  const pole: Rgb = contrast(BLACK, bg) >= contrast(WHITE, bg) ? BLACK : WHITE;
  for (let t = 0; t <= 1.001; t += 0.05) {
    const c = blend(pole, t, fg);
    if (contrast(blend(c, alpha, bg), bg) >= 4.5) return c;
  }
  return pole;
}

export type HaPalette = {
  surface: Rgb;
  fill: Rgb;
  text: Rgb;
  text2: Rgb;
  ink: Rgb;
  accent: Rgb;
  accentText: Rgb;
  accent2: Rgb;
  /** the status colours read as text (4.5:1), so one colour serves the dots, bars and words alike */ status: Record<
    'ok' | 'warn' | 'bad' | 'heat' | 'cool',
    Rgb
  >;
};

/** The resolved Home Assistant colours made readable on the card surface. `override` is the person's own `look.palette` (accent, accent2, text) and wins over the theme. */
export function haPalette(
  colors: HaColors,
  override: Partial<Record<'accent' | 'accent2' | 'text', string>> = {},
): HaPalette {
  const page = opaque(colors.page, colors.card.a >= 1 ? colors.card.rgb : WHITE);
  const surface = opaque(colors.card, page);
  const own = (k: 'accent' | 'accent2' | 'text', fallback: Rgb): Rgb =>
    override[k] ? (parseHex(override[k]) ?? fallback) : fallback;
  const accent = own('accent', colors.primary.rgb);
  const accent2 = own('accent2', colors.accent.rgb);
  const status = {} as HaPalette['status'];
  for (const k of ['ok', 'warn', 'bad', 'heat', 'cool'] as const)
    status[k] = reach(colors[k].rgb, surface, 4.5);
  return {
    surface,
    fill: opaque(colors.fill, surface),
    // the cards draw muted text as the text colour at 60 %: the theme's text moves a little towards black or white when that would not read
    text: muteTint(readableText(own('text', colors.text.rgb), surface), surface, MUTED),
    text2: readableText(colors.text2.rgb, surface),
    ink: readableInk(reach(accent, surface, 3), BLACK, WHITE),
    accent: reach(accent, surface, 3),
    accentText: reach(accent, surface, 4.5),
    accent2: reach(accent2, surface, 3),
    status,
  };
}

const hexVars = (name: string, c: Rgb): Record<string, string> => ({
  [name]: toHex(c),
  [`${name}-rgb`]: toChannels(c),
});

/** The corner radius when the theme sets none (Home Assistant's own default for a card). */
const FALLBACK_RADIUS = '12px';

/**
 * The custom properties of the `ha` look. `live`: the card surface, border, radius, shadow and font are Home Assistant's own variables (they follow the theme at once, `card_mod`
 * and per view themes included); not live (a card that forces `theme: dark` or `light`): the default theme's values, fixed.
 */
export function haVars(pal: HaPalette, live: boolean, dark: boolean): Record<string, string> {
  const fb = haDefaults(dark);
  const v: Record<string, string> = {
    ...hexVars('--ml-bg1', pal.surface),
    ...hexVars('--ml-bg2', pal.surface),
    ...hexVars('--ml-bg3', pal.fill),
    ...hexVars('--ml-text', pal.text),
    ...hexVars('--ml-accent', pal.accent),
    ...hexVars('--ml-accent2', pal.accent2),
    ...hexVars('--ml-ink', pal.ink),
    '--ml-accent-text': toHex(pal.accentText),
    '--dc-text2': toHex(pal.text2),
    '--ml-card-a': '0',
  };
  for (const [k, c] of Object.entries(pal.status)) v[`--dc-${k}`] = toHex(c);
  if (live) {
    v['--dc-surface'] =
      `var(--ha-card-background, var(--card-background-color, ${toHex(fb.card.rgb)}))`;
    v['--dc-border-w'] = 'var(--ha-card-border-width, 1px)';
    v['--dc-border-c'] =
      `var(--ha-card-border-color, var(--divider-color, ${dark ? '#3a3a3a' : '#e0e0e0'}))`;
    v['--dc-shadow'] = 'var(--ha-card-box-shadow, none)';
    v['--ml-radius'] = `var(--ha-card-border-radius, ${FALLBACK_RADIUS})`;
    // the last fallback is a font stack, never `inherit`: as the value of a custom property that keyword means "the parent's custom property", which is not set
    v['--ml-font'] =
      'var(--ha-font-family-body, var(--paper-font-body1_-_font-family, Roboto, Noto, sans-serif))';
    v['--ml-num-font'] = v['--ml-font'];
    v['--ml-font-size'] = 'var(--ha-font-size-m, 14px)';
    v['--ml-weight'] = 'var(--ha-font-weight-normal, 400)';
  } else {
    v['--dc-surface'] = toHex(pal.surface);
    v['--dc-border-w'] = '1px';
    v['--dc-border-c'] = dark ? '#3a3a3a' : '#e0e0e0';
    v['--dc-shadow'] = 'none';
    v['--ml-radius'] = FALLBACK_RADIUS;
    v['--ml-weight'] = '400';
  }
  return v;
}

/** The `r g b` triples of the colours a theme maps onto the classic look (Home Assistant publishes `--rgb-*` with commas, which `rgb(var(x) / .1)` cannot use). */
export function haTriples(pal: HaPalette): Record<string, string> {
  return {
    '--ml-bg1-rgb': toChannels(pal.surface),
    '--ml-bg2-rgb': toChannels(pal.surface),
    '--ml-bg3-rgb': toChannels(pal.surface),
    '--ml-text-rgb': toChannels(pal.text),
    '--ml-accent-rgb': toChannels(pal.accent),
    '--ml-accent2-rgb': toChannels(pal.accent2),
    '--ml-ink-rgb': toChannels(pal.ink),
  };
}

/** The hex palette the JavaScript of a card reads (`look.look.palette`: the pie and bar palettes grow from the two accents). */
export const haHexPalette = (
  pal: HaPalette,
): Record<'bg1' | 'bg2' | 'bg3' | 'accent' | 'accent2' | 'text' | 'ink', string> => ({
  bg1: toHex(pal.surface),
  bg2: toHex(pal.surface),
  bg3: toHex(pal.fill),
  accent: toHex(pal.accent),
  accent2: toHex(pal.accent2),
  text: toHex(pal.text),
  ink: toHex(pal.ink),
});

/** The contrast of every pair a card draws, for the test and the docs: [label, ratio, minimum]. */
export function haContrastChecks(pal: HaPalette): [string, number, number][] {
  const c = (a: Rgb, b: Rgb) => Math.round(contrast(a, b) * 100) / 100;
  const dim = (t: Rgb) => blend(t, DIM, pal.surface);
  return [
    ['text on card', c(pal.text, pal.surface), 4.5],
    ['secondary text on card', c(pal.text2, pal.surface), 4.5],
    ['text at secondary opacity', c(dim(pal.text), pal.surface), 4.5],
    ['muted text at 60 %', c(blend(pal.text, MUTED, pal.surface), pal.surface), 4.5],
    ['text on a tile', c(pal.text, blend(pal.text, 0.06, pal.surface)), 4.5],
    ['accent as text', c(pal.accentText, pal.surface), 4.5],
    ['accent graphics', c(pal.accent, pal.surface), 3],
    ['second accent graphics', c(pal.accent2, pal.surface), 3],
    ['ink on accent', c(pal.ink, pal.accent), 4.5],
    ...Object.entries(pal.status).map(([k, s]): [string, number, number] => [
      `${k} colour`,
      c(s, pal.surface),
      4.5,
    ]),
  ];
}
