// The one place chart colours are chosen (docs/mobile.md, "Charts"). Every colour is a theme token, so it follows the theme, the status palette (red-green and
// blue-yellow safe) and the dashboard's accent; test/core/utils/chart-colors.utils.test.ts checks each one against the surfaces of every theme (3:1, WCAG 1.4.11 for graphics).
// The `-text` status tokens are the theme's own readable versions of those hues, so a legend can use the same colour for its words. Pure: strings only.

/** Series 0 is the card's accent (`--mv-a`, the theme accent unless the dashboard picked another); the rest are the theme's other hues, in an order that keeps neighbours apart. */
export const SERIES_COLORS: readonly string[] = [
  'var(--mv-a, var(--accent))',
  'var(--warn-text)',
  'var(--ok-text)',
  'color-mix(in srgb, var(--bad-text) 55%, var(--text))',
  'var(--info-text)',
  'var(--accent-hi)',
];

/** The colour of the i-th series (wraps; a chart holds at most 6). */
export const seriesColor = (i: number): string =>
  SERIES_COLORS[((i % SERIES_COLORS.length) + SERIES_COLORS.length) % SERIES_COLORS.length];

/** Gauge zones, low / fine / high, for the `zones` option of the Gauge card. `none` = one colour, the accent. */
export type ZoneSet = 'none' | 'good-low' | 'good-high' | 'good-middle';
export const ZONE_COLORS: Record<ZoneSet, readonly [string, string, string]> = {
  none: [SERIES_COLORS[0], SERIES_COLORS[0], SERIES_COLORS[0]],
  'good-low': ['var(--ok-text)', 'var(--warn-text)', 'var(--bad-text)'],
  'good-high': ['var(--bad-text)', 'var(--warn-text)', 'var(--ok-text)'],
  'good-middle': ['var(--info-text)', 'var(--ok-text)', 'var(--warn-text)'],
};

export const isZoneSet = (v: unknown): v is ZoneSet =>
  typeof v === 'string' && Object.hasOwn(ZONE_COLORS, v);
