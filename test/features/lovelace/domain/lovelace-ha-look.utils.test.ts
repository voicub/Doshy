import { expect, test } from 'vitest';
import { contrast } from '@/core/lib/theme-color.utils';
import { cardLook } from '@/features/lovelace/domain/lovelace-look.utils';
import {
  HA_TOKENS,
  HA_TOKEN_NAMES,
  haContrastChecks,
  haDefaults,
  haPalette,
  haVars,
  parseCssColor,
  type HaColors,
} from '@/features/lovelace/domain/lovelace-ha-look.utils';
import { withStatusVars } from '@/features/lovelace/domain/lovelace-ha-status.utils';
import { validateConfig } from '@/features/lovelace/domain/lovelace-schema.utils';
import { BUTTON_SPEC } from '@/features/lovelace/domain/doshy-button.spec';
import { LOOK_FIELD_SPECS } from '@/features/lovelace/domain/lovelace-common.spec';

const env = (dark: boolean, ha?: HaColors) => ({
  dark,
  reducedMotion: false,
  ha: ha ? () => ha : undefined,
});

// a blue-primary dark theme and a green-primary light one, as a custom theme would define them
const custom = (over: Record<string, string>, dark: boolean): HaColors => {
  const c = haDefaults(dark);
  for (const [k, v] of Object.entries(over)) c[k as keyof HaColors] = parseCssColor(v)!;
  return c;
};
const BLUE_DARK = custom(
  {
    card: '#0f1b2d',
    page: '#08111f',
    fill: '#16263d',
    text: '#e8eefc',
    text2: '#9fb0cf',
    primary: '#3b82f6',
    accent: '#22d3ee',
  },
  true,
);
const GREEN_LIGHT = custom(
  {
    card: '#f4fbf4',
    page: '#e8f3e8',
    fill: '#dcebdc',
    text: '#1b2a1b',
    text2: '#4d634d',
    primary: '#2e9e4a',
    accent: '#c2410c',
  },
  false,
);
const THEMES: [string, HaColors][] = [
  ['Home Assistant dark', haDefaults(true)],
  ['Home Assistant light', haDefaults(false)],
  ['blue dark', BLUE_DARK],
  ['green light', GREEN_LIGHT],
];

test('the default look of a card is `ha`, and `ha`, `atelier`, `classic` are all valid values of the look option', () => {
  expect(cardLook({}, env(true)).preset).toBe('ha');
  expect(cardLook({ look: 'ha' }, env(true)).preset).toBe('ha');
  expect(cardLook({ look: { preset: 'classic' } }, env(true)).preset).toBe('classic');
  const choices =
    LOOK_FIELD_SPECS.find((f) => f.key === 'look.preset')?.choices?.map((c) => c.value) ?? [];
  expect(choices[0]).toBe('ha');
  for (const preset of ['ha', 'atelier', 'classic']) {
    expect(choices).toContain(preset);
    expect(validateConfig(BUTTON_SPEC, { type: 'custom:doshy-button', look: { preset } })).toEqual(
      [],
    );
  }
  expect(
    validateConfig(BUTTON_SPEC, { type: 'custom:doshy-button', look: { preset: 'nope' } })[0],
  ).toContain('must be one of');
});

test('the token map names only Home Assistant variables, each with a dark and a light value', () => {
  for (const t of HA_TOKEN_NAMES) {
    expect(HA_TOKENS[t].vars.length).toBeGreaterThan(0);
    for (const v of HA_TOKENS[t].vars) expect(v).toMatch(/^--[a-z-]+$/);
    expect(parseCssColor(HA_TOKENS[t].dark)).not.toBeNull();
    expect(parseCssColor(HA_TOKENS[t].light)).not.toBeNull();
  }
});

test('the ha look reads Home Assistant: surface, border, radius, shadow and font are the theme variables', () => {
  const l = cardLook({}, env(true));
  const css = l.css;
  expect(css).toContain('--dc-surface:var(--ha-card-background, var(--card-background-color');
  expect(css).toContain('--dc-border-w:var(--ha-card-border-width');
  expect(css).toContain('--dc-border-c:var(--ha-card-border-color, var(--divider-color');
  expect(css).toContain('--ml-radius:var(--ha-card-border-radius');
  expect(css).toContain('--dc-shadow:var(--ha-card-box-shadow');
  expect(css).toContain('--ml-font:var(--ha-font-family-body');
  expect(css).toContain('--ml-glow:0');
  expect(css).toContain('--ml-card-a:0');
  // `inherit` as the last fallback of a custom property means "the parent's custom property", which is unset: the font stack is spelled out
  expect(css).not.toMatch(/--ml-(num-)?font:[^;]*inherit/);
  expect(css).toContain('--ml-num-font:var(--ha-font-family-body');
  // no Doshy theme token leaks in
  expect(css).not.toMatch(/var\(--(bg|panel|accent|text)\b/);
});

test('a card that forces a scheme gets that scheme of the default Home Assistant theme, fixed', () => {
  const l = cardLook({ theme: 'light' }, env(true, BLUE_DARK));
  expect(l.css).not.toContain('var(--ha-card-background');
  expect(l.css).toContain('--ml-bg1:#ffffff');
  expect(l.attrs['data-ml-scheme']).toBe('light');
});

test('colours the person sets on the look win over the theme; a card style or radius they set stays', () => {
  const l = cardLook(
    {
      look: {
        preset: 'ha',
        palette: { accent: '#ff0066' },
        shape: { radius: 20 },
        card: { style: 'outline' },
      },
    },
    env(true),
  );
  expect(l.css).toContain('--ml-accent:#ff0066');
  expect(l.css).toContain('--ml-radius:20px');
  expect(l.attrs['data-ml-card']).toBe('outline');
  expect(l.look.palette.accent).toBe('#ff0066');
});

test("the hex palette the cards draw series from is the theme's primary and accent", () => {
  const l = cardLook({}, env(true, BLUE_DARK));
  expect(l.look.palette.accent.toLowerCase()).toBe('#3b82f6');
  expect(l.look.palette.accent2.toLowerCase()).toBe('#22d3ee');
});

test.each(THEMES)(
  'every token ramp reads on the card surface in %s (text and status 4.5:1, accents 3:1)',
  (_name, colors) => {
    const fails = haContrastChecks(haPalette(colors)).filter(([, ratio, min]) => ratio < min);
    expect(fails).toEqual([]);
  },
);

test('a primary that does not read on the card is moved just far enough, keeping its hue', () => {
  const light = haPalette(haDefaults(false));
  // #03a9f4 on white is 2.8:1: the accent gets to 3:1, the text accent to 4.5:1
  expect(contrast(light.accent, light.surface)).toBeGreaterThanOrEqual(3);
  expect(contrast(light.accentText, light.surface)).toBeGreaterThanOrEqual(4.5);
  const dark = haPalette(haDefaults(true));
  expect(dark.accent).toEqual([3, 169, 244]);
});

test('a translucent card surface is laid over the page colour', () => {
  const colors = custom({ card: 'rgba(255, 255, 255, 0.5)', page: '#000000' }, true);
  expect(haPalette(colors).surface.map(Math.round)).toEqual([128, 128, 128]);
});

test('the status variables carry the Home Assistant status colours, repaired to read as text', () => {
  const light = haVars(haPalette(haDefaults(false)), true, false);
  const dark = haVars(haPalette(haDefaults(true)), true, true);
  for (const k of ['ok', 'warn', 'bad', 'heat', 'cool']) {
    expect(light[`--dc-${k}`]).toMatch(/^#[0-9a-f]{6}$/);
    expect(dark[`--dc-${k}`]).toMatch(/^#[0-9a-f]{6}$/);
  }
  // Home Assistant's warning orange is 2:1 on white: the light theme gets the same orange, darker; the dark theme keeps it
  expect(dark['--dc-warn']).toBe('#ffa600');
  expect(light['--dc-warn']).not.toBe('#ffa600');
});

test('computed colours of every browser notation parse', () => {
  expect(parseCssColor('rgb(3, 169, 244)')).toEqual({ rgb: [3, 169, 244], a: 1 });
  expect(parseCssColor('rgba(225, 225, 225, 0.12)')).toEqual({ rgb: [225, 225, 225], a: 0.12 });
  expect(parseCssColor('rgb(10 20 30 / 50%)')).toEqual({ rgb: [10, 20, 30], a: 0.5 });
  expect(parseCssColor('color(srgb 0.5 0.25 1 / 0.4)')?.rgb).toEqual([128, 64, 255]);
  expect(parseCssColor('#336699')).toEqual({ rgb: [51, 102, 153], a: 1 });
  expect(parseCssColor('#33669980')?.a).toBeCloseTo(0.5, 1);
  expect(parseCssColor('oklch(0.5 0.1 200)')).toBeNull();
  expect(parseCssColor('linear-gradient(red, blue)')).toBeNull();
});

test('the status literals of the cards go through the Home Assistant variables, other colours stay', () => {
  expect(withStatusVars('fill:#ffb020;stroke:#3DDC84')).toBe(
    'fill:var(--dc-warn, #ffb020);stroke:var(--dc-ok, #3DDC84)',
  );
  expect(withStatusVars('color-mix(in srgb, #ff8a3d 20%, transparent)')).toContain(
    'var(--dc-heat, #ff8a3d)',
  );
  expect(withStatusVars('#4aa8ff #4aa8ffaa #123456')).toBe(
    'var(--dc-cool, #4aa8ff) #4aa8ffaa #123456',
  );
});
