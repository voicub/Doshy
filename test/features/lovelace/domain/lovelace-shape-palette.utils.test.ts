import { expect, test } from 'vitest';
import {
  blend,
  hexToHsl,
  hslCss,
  paletteColors,
  shade,
} from '@/features/lovelace/domain/lovelace-shape-palette.utils';

test('hexToHsl reads short and long hex and rejects the rest', () => {
  expect(hexToHsl('#ff0000')).toEqual({ h: 0, s: 1, l: 0.5 });
  expect(hexToHsl('#0f0')?.h).toBe(120);
  expect(hexToHsl('#808080')?.s).toBe(0);
  expect(hexToHsl('var(--x)')).toBeNull();
  expect(hexToHsl('')).toBeNull();
});

test('hslCss wraps the hue and rounds', () => {
  expect(hslCss({ h: 370, s: 0.5, l: 0.5 })).toBe('hsl(10 50% 50%)');
  expect(hslCss({ h: -10, s: 1, l: 0.25 })).toBe('hsl(350 100% 25%)');
});

test('paletteColors returns n distinct colours starting with the accent', () => {
  for (const n of [1, 2, 3, 5, 12, 40]) {
    const p = paletteColors('#33ccaa', '#aa66ff', n);
    expect(p).toHaveLength(n);
    expect(new Set(p).size).toBe(n);
  }
  expect(paletteColors('#33ccaa', '#aa66ff', 2)[1]).toBe(hslCss(hexToHsl('#aa66ff')!));
});

test('paletteColors survives empty, huge and non hex input', () => {
  expect(paletteColors('#fff', '#000', 0)).toEqual([]);
  expect(paletteColors('#fff', '#000', -3)).toEqual([]);
  expect(paletteColors('#fff', '#000', 1000)).toHaveLength(64);
  expect(paletteColors('var(--a)', 'var(--b)', 4)).toHaveLength(4);
  expect(paletteColors('#808080', '#808080', 3)[0]).toContain('60%');
});

test('mono mode steps the lightness down', () => {
  const p = paletteColors('#3366ff', '#ff0000', 4, 'mono');
  const l = p.map((c) => Number(/(\d+(?:\.\d+)?)%\)$/.exec(c)![1]));
  expect(l).toEqual([...l].sort((a, b) => b - a));
});

test('shade and blend build color-mix strings', () => {
  expect(shade('red', 0.4)).toContain('white');
  expect(shade('red', -0.4)).toContain('black');
  expect(blend('red', 'blue', 0.25)).toBe('color-mix(in srgb, blue 25%, red)');
  expect(blend('red', 'blue', 5)).toContain('100%');
});
