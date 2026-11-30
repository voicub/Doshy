import { esc } from '@/features/lovelace/domain/lovelace-html.utils';

// The small icon set the media, people and cover cards draw themselves (one stroke style, `currentColor`), so they look the same in Home Assistant and everywhere else. An element
// whose `icon` style is set uses that mdi icon through `ha-icon` instead. Returns markup; no DOM.

const S =
  'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
const F = 'fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"';

const GLYPHS: Record<string, string> = {
  play: `<path ${F} d="M8.2 5.6v12.8l10.6-6.4z"/>`,
  pause: `<rect ${F} x="6.6" y="5.2" width="3.6" height="13.6" rx="1.3"/><rect ${F} x="13.8" y="5.2" width="3.6" height="13.6" rx="1.3"/>`,
  stop: `<rect ${F} x="6.4" y="6.4" width="11.2" height="11.2" rx="2"/>`,
  next: `<path ${F} d="M6 6.4v11.2l8.2-5.6z"/><rect ${F} x="15.6" y="6" width="2.6" height="12" rx="1.1"/>`,
  previous: `<path ${F} d="M18 6.4v11.2L9.8 12z"/><rect ${F} x="5.8" y="6" width="2.6" height="12" rx="1.1"/>`,
  shuffle: `<path ${S} d="M4 7h3c2.2 0 3.4 1.2 4.6 3l1.8 2.6c1.2 1.8 2.4 3 4.6 3H20M4 17h3c1.4 0 2.4-.5 3.2-1.4M13.6 8.2C14.5 7.5 15.5 7 17 7h3M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/>`,
  repeat: `<path ${S} d="M7 7h10a3 3 0 0 1 3 3v1.5M17 17H7a3 3 0 0 1-3-3v-1.5M15 4.5 17.5 7 15 9.5M9 14.5 6.5 17 9 19.5"/>`,
  'repeat-one': `<path ${S} d="M7 7h10a3 3 0 0 1 3 3v1.5M17 17H7a3 3 0 0 1-3-3v-1.5M15 4.5 17.5 7 15 9.5M9 14.5 6.5 17 9 19.5"/><text x="12" y="14.6" font-size="7.5" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none">1</text>`,
  volume: `<path ${F} d="M4 10v4h3.4l4.6 3.8V6.2L7.4 10z"/><path ${S} d="M15.2 9.3a4 4 0 0 1 0 5.4M17.6 7a7.2 7.2 0 0 1 0 10"/>`,
  'volume-low': `<path ${F} d="M4 10v4h3.4l4.6 3.8V6.2L7.4 10z"/><path ${S} d="M15.2 9.3a4 4 0 0 1 0 5.4"/>`,
  'volume-off': `<path ${F} d="M4 10v4h3.4l4.6 3.8V6.2L7.4 10z"/><path ${S} d="m15.6 9.6 4.8 4.8M20.4 9.6l-4.8 4.8"/>`,
  power: `<path ${S} d="M12 3.6v8M7.3 6.9a7.2 7.2 0 1 0 9.4 0"/>`,
  group: `<circle ${S} cx="9" cy="12" r="5"/><circle ${S} cx="15" cy="12" r="5"/>`,
  note: `<path ${S} d="M9 17.5V6.2l10-2v11.3"/><circle ${F} cx="7" cy="17.6" r="2.3"/><circle ${F} cx="17" cy="15.6" r="2.3"/>`,
  minus: `<path ${S} d="M6 12h12"/>`,
  plus: `<path ${S} d="M6 12h12M12 6v12"/>`,
  up: `<path ${S} d="m6 15 6-6 6 6"/>`,
  down: `<path ${S} d="m6 9 6 6 6-6"/>`,
  battery: `<rect ${S} x="3.5" y="8" width="15" height="8" rx="2"/><path ${S} d="M21 11v2"/>`,
  pin: `<path ${S} d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle ${S} cx="12" cy="10" r="2.3"/>`,
  car: `<path ${S} d="M5 16.5v-4l1.6-4.2a1.6 1.6 0 0 1 1.5-1h7.8a1.6 1.6 0 0 1 1.5 1L19 12.5v4zM5 12.5h14"/><circle ${F} cx="8.2" cy="14.6" r=".8"/><circle ${F} cx="15.8" cy="14.6" r=".8"/><path ${S} d="M6.4 16.5v1.6M17.6 16.5v1.6"/>`,
  drop: `<path ${S} d="M12 4.5s5.5 5.6 5.5 9.6a5.5 5.5 0 0 1-11 0c0-4 5.5-9.6 5.5-9.6z"/>`,
  wind: `<path ${S} d="M4 9h9.5a2.5 2.5 0 1 0-2.4-3.2M4 13h13a2.5 2.5 0 1 1-2.4 3.2M4 17h6"/>`,
  gauge: `<path ${S} d="M5 17a8 8 0 1 1 14 0M12 13l3.2-3.6"/>`,
  sun: `<circle ${S} cx="12" cy="12" r="3.8"/><path ${S} d="M12 3.6v2M12 18.4v2M3.6 12h2M18.4 12h2M6.1 6.1l1.4 1.4M16.5 16.5l1.4 1.4M6.1 17.9l1.4-1.4M16.5 7.5l1.4-1.4"/>`,
  open: `<path ${S} d="m7 14 5-5 5 5"/>`,
  close: `<path ${S} d="m7 10 5 5 5-5"/>`,
  home: `<path ${S} d="M4.5 11 12 4.5 19.5 11M6.5 9.8V19h11V9.8"/>`,
};

export type GlyphName = keyof typeof GLYPHS;

/** The inline icon `name` as an `svg` element (24 unit box, scaled by `--dc-size` or the CSS of its parent); empty for an unknown name. */
export function glyph(name: string, cls = 'mi'): string {
  const body = GLYPHS[name];
  return body
    ? `<svg class="${esc(cls)}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`
    : '';
}

/** The glyph, or the person's own mdi icon when their element style sets one. */
export const iconOr = (name: string, custom: string | undefined, cls = 'mi'): string =>
  custom ? `<ha-icon class="${esc(cls)}" icon="${esc(custom)}"></ha-icon>` : glyph(name, cls);
