import { expect, test } from 'vitest';
import { animationOf, colorValue, cssValue, styleToCss, styleToSvg } from '@/features/lovelace/domain/lovelace-style.utils';

test('css values refuse what could end a declaration or load something', () => {
  for (const bad of ['red; background: url(x)', 'url(http://x)', 'a}b', '"x"', "x'y", 'expression(1)', '/* c */', '@import x', 'javascript:1', '<b>', 'a\\b', 'x'.repeat(201), '', '  ', {}, null])
    expect(cssValue(bad), String(bad)).toBe('');
  expect(cssValue('rgb(10 20 30 / 0.5)')).toBe('rgb(10 20 30 / 0.5)');
  expect(cssValue('var(--primary-color)')).toBe('var(--primary-color)');
  expect(cssValue(12)).toBe('12');
});

test('colour words stand for the look and the entity', () => {
  expect(colorValue('accent')).toBe('var(--ml-accent)');
  expect(colorValue('accent2')).toBe('var(--ml-accent2)');
  expect(colorValue('text')).toBe('var(--ml-text)');
  expect(colorValue('state', 'rgb(1 2 3)')).toBe('rgb(1 2 3)');
  expect(colorValue('state', null)).toBe('var(--ml-accent)');
  expect(colorValue('primary')).toBe('var(--primary-color)');
  expect(colorValue('red')).toBe('var(--red-color, red)');
  expect(colorValue('#ff0')).toBe('#ff0');
  expect(colorValue('red;x')).toBe('');
  expect(colorValue(undefined)).toBe('');
});

test('html element style: text, box, glow, visibility, ranges clamped', () => {
  expect(styleToCss(undefined)).toBe('');
  const css = styleToCss({ color: '#fff', opacity: 3, font_size: 5000, font_weight: 650.4, letter_spacing: 1, align: 'center', padding: 8, radius: 12, border: 2, border_color: 'accent', shadow: 50, glow: 40, blur: 10, size: 28, visible: false });
  expect(css).toContain('color:#fff');
  expect(css).toContain('opacity:1');
  expect(css).toContain('font-size:200px');
  expect(css).toContain('font-weight:650');
  expect(css).toContain('text-align:center');
  expect(css).toContain('border:2px solid var(--ml-accent)');
  expect(css).toContain('box-shadow:');
  expect(css).toContain('backdrop-filter:blur(10px)');
  expect(css).toContain('--dc-size:28px');
  expect(css).toContain('display:none');
  expect(css).not.toContain('NaN');
});

test('a bad font or colour is dropped, a look font name is mapped', () => {
  expect(styleToCss({ font_family: 'mono' })).toContain('ui-monospace');
  expect(styleToCss({ font_family: 'Comic; x' })).toBe('');
  expect(styleToCss({ color: 'red; x' })).toBe('');
});

test('svg style: colour variable, width, dash, opacities, glow', () => {
  const s = styleToSvg({ color: '#0f0', width: 3, dash: '4 3', opacity: 0.5, fill: 0.2, glow: 50 }, { stroke: 'red' });
  expect(s).toContain('--dc-c:#0f0');
  expect(s).toContain('stroke-width:3');
  expect(s).toContain('stroke-dasharray:4 3');
  expect(s).toContain('opacity:0.5');
  expect(s).toContain('fill-opacity:0.2');
  expect(s).toContain('drop-shadow');
  expect(styleToSvg({}, { stroke: 'red' })).toBe('--dc-c:red');
  expect(styleToSvg({ dash: 'x;y' })).toBe('');
  expect(styleToSvg({ visible: false })).toBe('display:none');
});

test('animation class and speed', () => {
  expect(animationOf({})).toEqual({ cls: '', style: '' });
  expect(animationOf({ animation: 'none' }).cls).toBe('');
  expect(animationOf({ animation: 'pulse', animation_speed: 2 })).toEqual({ cls: 'anim-pulse', style: '--dc-speed:0.5;' });
  expect(animationOf({ animation: 'spin', animation_speed: 100 }).style).toBe('--dc-speed:0.25;');
  expect(animationOf({ animation: 'wobble' as never }).cls).toBe('');
});
