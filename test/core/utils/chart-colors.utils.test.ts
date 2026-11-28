// Every chart colour is a theme token; this reads src/app/theme-tokens.css like test/lib/themeContrast.test.ts and checks the series and zone colours stand out
// (3:1, WCAG 1.4.11) from the surfaces a card sits on, in every theme and status palette.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { SERIES_COLORS, ZONE_COLORS, seriesColor } from '@/core/utils/chart-colors.utils';
import { STATUS_PALETTES, THEME_IDS, schemeOf, type ThemeId } from '@/core/lib/theme.utils';
import { blend, contrast, parseChannels, parseHex, type Rgb } from '@/core/lib/theme-color.utils';

const CSS = readFileSync(
  new URL('../../../src/app/theme-tokens.css', import.meta.url),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');
const blocks = new Map<string, Map<string, string>>();
for (const m of CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const sel = m[1].trim().replace(/\s+/g, ' ');
  const t = blocks.get(sel) ?? new Map<string, string>();
  for (const d of m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) t.set(d[1], d[2].trim());
  blocks.set(sel, t);
}

function tokens(id: ThemeId, status: string): Map<string, string> {
  const t = new Map(
    blocks.get(id === 'neon' ? ':root, [data-theme="neon"]' : `[data-theme="${id}"]`),
  );
  if (status === 'standard') return t;
  for (const sel of [
    `[data-status="${status}"]`,
    ...(schemeOf(id) === 'light' ? [`[data-scheme="light"][data-status="${status}"]`] : []),
  ])
    for (const [k, v] of blocks.get(sel) ?? []) t.set(k, v);
  return t;
}

function rgb(t: Map<string, string>, name: string): Rgb {
  let v = t.get(name) ?? '';
  const ref = /^var\((--[\w-]+)\)$/.exec(v);
  if (ref) v = t.get(ref[1]) ?? '';
  const c = parseHex(v) ?? parseChannels(v);
  assert.ok(c, `${name} is not a colour: "${v}"`);
  return c;
}

/** The colour a chart token resolves to: a plain `var(--x)`, or the 55/45 mix the palette uses. */
function resolve(t: Map<string, string>, css: string): Rgb {
  const mix = /^color-mix\(in srgb, var\((--[\w-]+)\) (\d+)%, var\((--[\w-]+)\)\)$/.exec(css);
  if (mix) return blend(rgb(t, mix[1]), Number(mix[2]) / 100, rgb(t, mix[3]));
  const v = /var\((--[\w-]+)(?:, var\((--[\w-]+)\))?\)/.exec(css);
  assert.ok(v, `unsupported colour ${css}`);
  return rgb(t, v[2] ?? v[1]); // --mv-a falls back to the accent
}

for (const id of THEME_IDS)
  for (const status of STATUS_PALETTES) {
    test(`chart colours stand out: ${id} / ${status}`, () => {
      const t = tokens(id, status);
      const bg = rgb(t, '--bg');
      const surfaces = [
        bg,
        rgb(t, '--panel-solid'),
        blend(rgb(t, '--panel-rgb'), Math.min(1, 0.94 * Number(t.get('--panel-k'))), bg),
      ];
      const all = [...SERIES_COLORS, ...Object.values(ZONE_COLORS).flat()];
      for (const css of new Set(all))
        for (const s of surfaces)
          assert.ok(
            contrast(resolve(t, css), s) >= 3,
            `${css} on a ${id}/${status} surface: ${contrast(resolve(t, css), s).toFixed(2)}`,
          );
    });
  }

test('series colours wrap and are distinct', () => {
  assert.equal(new Set(SERIES_COLORS).size, SERIES_COLORS.length);
  assert.equal(seriesColor(SERIES_COLORS.length), seriesColor(0));
  assert.equal(seriesColor(-1), SERIES_COLORS[SERIES_COLORS.length - 1]);
});
