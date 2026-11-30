import type { Animation, ElementStyle } from '@/features/lovelace/domain/lovelace-config.model';
import { ANIMATIONS } from '@/features/lovelace/domain/lovelace-config.model';
import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';

// From an ElementStyle (the config of one element, rules already merged) to CSS: a `style` attribute for HTML elements and one for SVG shapes. Values come from the dashboard's
// own YAML, still every string is cleaned of what could end a declaration or open a url (the cards are shadow DOM, but a card config can be pasted from anywhere). Pure.

/** A CSS value from config text: no `;`, braces, angle brackets, quotes, backslashes, comments, `url(`, `expression(`, `@import`. Empty when nothing safe is left. */
export function cssValue(raw: unknown): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  const s = String(raw).trim();
  if (!s || s.length > 200) return '';
  if (/[;{}<>"'\\]|\/\*|\*\/|url\s*\(|expression\s*\(|@import|javascript:/i.test(s)) return '';
  return s;
}

/** `accent`, `accent2`, `text` and `state` stand for the look's colours (and the entity's own); anything else is CSS. */
export function colorValue(raw: string | undefined, stateColor?: string | null): string {
  const c = cssValue(raw);
  if (!c) return '';
  if (c === 'accent') return 'var(--ml-accent)';
  if (c === 'accent2') return 'var(--ml-accent2)';
  if (c === 'text') return 'var(--ml-text)';
  if (c === 'state') return stateColor ?? 'var(--ml-accent)';
  if (
    /^(primary|accent|red|pink|purple|deep-purple|indigo|blue|light-blue|cyan|teal|green|light-green|lime|yellow|amber|orange|deep-orange|brown|light-grey|grey|dark-grey|blue-grey|black|white|disabled)$/.test(
      c,
    )
  )
    return c === 'primary' ? 'var(--primary-color)' : `var(--${c}-color, ${c})`;
  return c;
}

export const FONT_CSS: Record<string, string> = {
  system: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  geist: 'var(--font-geist-sans), system-ui, sans-serif',
  mono: "ui-monospace, 'SF Mono', Menlo, monospace",
  serif: "ui-serif, 'New York', Georgia, serif",
  rounded: "ui-rounded, 'SF Pro Rounded', Nunito, system-ui, sans-serif",
  condensed: "'Barlow Condensed', 'Roboto Condensed', 'Arial Narrow', system-ui, sans-serif",
};

const px = (n: unknown, lo: number, hi: number): string | null =>
  typeof n === 'number' && Number.isFinite(n) ? `${clamp(n, lo, hi)}px` : null;

export const isAnimation = (v: unknown): v is Animation =>
  typeof v === 'string' && (ANIMATIONS as readonly string[]).includes(v);

/** The animation of an element as CSS custom properties the base stylesheet reads (`.anim-pulse`...): class and duration scale. */
export function animationOf(s: ElementStyle): { cls: string; style: string } {
  if (!isAnimation(s.animation) || s.animation === 'none') return { cls: '', style: '' };
  const speed = clamp(typeof s.animation_speed === 'number' ? s.animation_speed : 1, 0.25, 4);
  return { cls: `anim-${s.animation}`, style: `--dc-speed:${+(1 / speed).toFixed(3)};` };
}

const glowShadow = (glow: number | undefined, color: string): string | null =>
  glow
    ? `0 0 ${Math.round(glow * 0.4)}px ${Math.round(glow * 0.05)}px color-mix(in srgb, ${color} ${Math.round(clamp(glow, 0, 100) * 0.7)}%, transparent)`
    : null;

/** Declarations for an HTML element (text, icon, tile, badge). `stateColor`: what `color: state` means. */
export function styleToCss(s: ElementStyle | undefined, stateColor?: string | null): string {
  if (!s) return '';
  const d: string[] = [];
  const color = colorValue(s.color, stateColor);
  if (color) d.push(`color:${color}`);
  if (s.background !== undefined && cssValue(s.background))
    d.push(`background:${colorValue(s.background, stateColor)}`);
  if (typeof s.opacity === 'number') d.push(`opacity:${clamp(s.opacity, 0, 1)}`);
  const fs = px(s.font_size, 6, 200);
  if (fs) d.push(`font-size:${fs}`);
  if (typeof s.font_weight === 'number')
    d.push(`font-weight:${clamp(Math.round(s.font_weight), 100, 900)}`);
  if (s.font_family) {
    const f = FONT_CSS[s.font_family] ?? cssValue(s.font_family);
    if (f) d.push(`font-family:${f}`);
  }
  const ls = px(s.letter_spacing, -5, 20);
  if (ls) d.push(`letter-spacing:${ls}`);
  if (s.align === 'left' || s.align === 'center' || s.align === 'right')
    d.push(`text-align:${s.align}`);
  const pad = px(s.padding, 0, 80);
  if (pad) d.push(`padding:${pad}`);
  const radius = px(s.radius, 0, 200);
  if (radius) d.push(`border-radius:${radius}`);
  const border = px(s.border, 0, 12);
  if (border)
    d.push(`border:${border} solid ${colorValue(s.border_color, stateColor) || 'currentColor'}`);
  else if (s.border_color && cssValue(s.border_color))
    d.push(`border-color:${colorValue(s.border_color, stateColor)}`);
  const shadows = [
    typeof s.shadow === 'number' && s.shadow > 0
      ? `0 ${Math.round(s.shadow * 0.12)}px ${Math.round(s.shadow * 0.3)}px rgb(0 0 0 / ${+(clamp(s.shadow, 0, 100) * 0.006).toFixed(2)})`
      : null,
    glowShadow(s.glow, color || 'var(--ml-accent)'),
  ].filter(Boolean);
  if (shadows.length) d.push(`box-shadow:${shadows.join(',')}`);
  const blur = px(s.blur, 0, 60);
  if (blur) d.push(`-webkit-backdrop-filter:blur(${blur});backdrop-filter:blur(${blur})`);
  const size = px(s.size, 4, 400);
  if (size) d.push(`--dc-size:${size}`);
  if (s.visible === false) d.push('display:none');
  return d.join(';');
}

/** Declarations for an SVG shape (a line, bar, slice, marker, grid line, label): stroke, fill, glow, opacity. `base` supplies the colour when the style has none. */
export function styleToSvg(
  s: ElementStyle | undefined,
  base: { stroke?: string; fill?: string } = {},
  stateColor?: string | null,
): string {
  const d: string[] = [];
  const color = colorValue(s?.color, stateColor) || base.stroke || '';
  if (color) d.push(`--dc-c:${color}`);
  if (typeof s?.width === 'number') d.push(`stroke-width:${clamp(s.width, 0, 40)}`);
  if (s?.dash && /^[\d .,]+$/.test(s.dash)) d.push(`stroke-dasharray:${s.dash}`);
  if (typeof s?.opacity === 'number') d.push(`opacity:${clamp(s.opacity, 0, 1)}`);
  if (typeof s?.fill === 'number') d.push(`fill-opacity:${clamp(s.fill, 0, 1)}`);
  if (s?.glow)
    d.push(
      `filter:drop-shadow(0 0 ${Math.round(clamp(s.glow, 0, 100) * 0.12)}px ${color || 'var(--ml-accent)'})`,
    );
  if (s?.visible === false) d.push('display:none');
  if (typeof s?.font_size === 'number') d.push(`font-size:${clamp(s.font_size, 6, 100)}px`);
  if (typeof s?.font_weight === 'number')
    d.push(`font-weight:${clamp(Math.round(s.font_weight), 100, 900)}`);
  if (s?.font_family) {
    const f = FONT_CSS[s.font_family] ?? cssValue(s.font_family);
    if (f) d.push(`font-family:${f}`);
  }
  return d.join(';');
}
