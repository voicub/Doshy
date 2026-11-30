import { toChannels } from '@/core/lib/theme-color.utils';
import { withBase } from '@/core/utils/base-path.utils';
import type { CardLook, FontFamily, LookPalette, Numerals } from './mobile-look.model';
import { DIM_ALPHA, cardAlpha, rgbOf } from './mobile-look-contrast.utils';
import { resolveCardLook, type ResolvedLook } from './mobile-look-resolve.utils';

/**
 * A resolved look as what the viewer root carries: CSS custom properties (colours as a hex AND as an `r g b` triple, so `rgb(var(--ml-accent-rgb) / .3)` works) and
 * `data-*` attributes for the choices CSS switches on. This is the whole contract between the look model and the stylesheets (docs/mobile.md, "Look"). Pure.
 *
 * Page background: `--ml-bg1..3`. Text: `--ml-text`, soft text = text at `--ml-text-dim-a`. Card surface = `rgb(var(--ml-veil-rgb) / var(--ml-card-a))` over the page.
 * `classic` maps the colours onto the app theme's tokens instead, so it looks exactly like the old viewer.
 */

const FONTS: Record<FontFamily, string> = {
  system: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  geist: 'var(--font-geist-sans), system-ui, sans-serif',
  mono: "var(--font-geist-mono), ui-monospace, 'SF Mono', Menlo, monospace",
  serif: "ui-serif, 'New York', Georgia, 'Times New Roman', serif",
  rounded:
    "ui-rounded, 'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Nunito, system-ui, sans-serif",
  condensed: "'Barlow Condensed', 'Roboto Condensed', 'Arial Narrow', system-ui, sans-serif",
};
const NUMBER_FONTS: Record<Numerals, string | null> = {
  normal: null,
  tabular: null,
  mono: FONTS.mono,
};

const PALETTE_KEYS = [
  'bg1',
  'bg2',
  'bg3',
  'accent',
  'accent2',
  'text',
  'ink',
] as const satisfies readonly (keyof LookPalette)[];
/** What each palette colour is in the app theme, for `classic` (hex custom property / `r g b` triple). */
const THEME_TOKEN: Record<(typeof PALETTE_KEYS)[number], readonly [hex: string, rgb: string]> = {
  bg1: ['var(--bg)', 'var(--panel-rgb)'],
  bg2: ['var(--bg-elev)', 'var(--panel-rgb)'],
  bg3: ['var(--panel-2)', 'var(--panel-rgb)'],
  accent: ['var(--accent)', 'var(--accent-rgb)'],
  accent2: ['var(--accent-hi)', 'var(--accent-hi-rgb)'],
  text: ['var(--text)', 'var(--text-rgb)'],
  ink: ['var(--accent-ink)', 'var(--text-rgb)'],
};

const px = (n: number) => `${n}px`;
const unit = (n: number) => String(Math.round(n) / 100);

/** The custom properties of a resolved look, for the viewer root. Colours: `#rrggbb` plus `-rgb` triples. */
export function lookCssVars(look: ResolvedLook): Record<string, string> {
  const v: Record<string, string> = {};
  for (const k of PALETTE_KEYS) {
    const [hex, rgb] = look.inheritTheme
      ? THEME_TOKEN[k]
      : [look.palette[k], toChannels(rgbOf(look.palette[k]))];
    v[`--ml-${k}`] = hex;
    v[`--ml-${k}-rgb`] = rgb;
  }
  const { background: b, card: c, shape: s, type: t, fx, icons: i } = look;
  v['--ml-veil-rgb'] = '255 255 255';
  v['--ml-card-a'] = String(cardAlpha(c.style, c.tint));
  v['--ml-text-dim-a'] = String(DIM_ALPHA);
  v['--ml-card-blur'] = px(c.blur);
  v['--ml-card-border'] = px(c.border);
  v['--ml-card-shadow'] = unit(c.shadow);
  v['--ml-card-tint'] = unit(c.tint);
  v['--ml-radius'] = px(s.corners === 'pill' ? 40 : s.corners === 'cut' ? 0 : s.radius);
  v['--ml-cut'] = px(s.corners === 'cut' ? s.radius : 0);
  v['--ml-font'] = FONTS[t.family];
  v['--ml-num-font'] = NUMBER_FONTS[t.numerals] ?? FONTS[t.family];
  v['--ml-num-variant'] = t.numerals === 'normal' ? 'normal' : 'tabular-nums';
  v['--ml-type-scale'] = String(t.scale);
  v['--ml-weight'] = String(t.weight);
  v['--ml-glow'] = unit(fx.glow);
  v['--ml-grain'] = unit(fx.grain);
  v['--ml-icon-size'] = String(i.size);
  v['--ml-icon-stroke'] = i.style === 'bold' ? '2.4' : i.style === 'light' ? '1.2' : '1.75';
  v['--ml-bg-angle'] = `${b.angle}deg`;
  v['--ml-bg-intensity'] = unit(b.intensity);
  v['--ml-bg-seed'] = String(b.seed);
  // seconds for one drift cycle: 0 speed = 0s, which the stylesheets read as "paused" (`data-ml-still`)
  v['--ml-bg-dur'] = b.speed === 0 ? '0s' : `${Math.round(90 - b.speed * 0.7)}s`;
  // CSS resolves this address itself, so the ingress prefix (docs/home-assistant.md) has to be in it already.
  if (b.kind === 'photo' && look.photo)
    v['--ml-photo'] = `url("${withBase(`/api/db/resources/${look.photo}`)}")`;
  return v;
}

const flag = (on: boolean) => (on ? '1' : '0');

/** The `data-*` attributes for the viewer root: what CSS selects on (`[data-ml-card='neon']`, `[data-ml-nav='dock']`...). */
export function lookAttrs(look: ResolvedLook): Record<string, string> {
  return {
    'data-look': look.preset,
    'data-ml-scheme': look.light ? 'light' : 'dark',
    'data-ml-bg': look.background.kind,
    'data-ml-still': flag(look.background.speed === 0),
    'data-ml-card': look.card.style,
    'data-ml-corners': look.shape.corners,
    'data-ml-icons': look.icons.style,
    'data-ml-nav': look.nav.kind,
    'data-ml-nav-pos': look.nav.position,
    'data-ml-labels': flag(look.nav.labels),
    'data-ml-hero': look.hero.style,
    'data-ml-greeting': flag(look.hero.greeting),
    'data-ml-scanlines': flag(look.fx.scanlines),
    'data-ml-parallax': flag(look.fx.parallax),
    'data-ml-cursor': flag(look.fx.cursorLight),
    'data-ml-lite': flag(look.lite),
    'data-ml-theme': flag(look.inheritTheme),
  };
}

/**
 * The per-card override as props for the card's frame: the custom properties it changes (surface veil, accent, glow, radius) and `data-ml-card` when its style differs.
 * Empty when the card has no override. The accent has been nudged to read on the card (AA).
 */
export function cardLookProps(
  look: ResolvedLook,
  card: CardLook | undefined,
): { vars: Record<string, string>; attrs: Record<string, string> } {
  if (!card) return { vars: {}, attrs: {} };
  const r = resolveCardLook(look, card);
  const vars: Record<string, string> = {
    '--ml-card-a': String(r.alpha),
    '--ml-glow': unit(r.glow),
    '--ml-radius': px(look.shape.corners === 'cut' ? 0 : r.radius),
  };
  if (r.accent) {
    vars['--ml-accent'] = r.accent;
    vars['--ml-accent-rgb'] = toChannels(rgbOf(r.accent));
  }
  return { vars, attrs: card.style ? { 'data-ml-card': r.style } : {} };
}
