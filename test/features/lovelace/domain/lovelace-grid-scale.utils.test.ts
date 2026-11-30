import { expect, test } from 'vitest';
import {
  buildScale,
  colorAt,
  curved,
  fade,
  fraction,
  legendGradient,
  legendStops,
  legendSwatches,
  mixColors,
  parseColor,
  quantize,
  type ColorScale,
} from '@/features/lovelace/domain/lovelace-grid-scale.utils';

const seq = (over: Partial<ColorScale> = {}): ColorScale => ({
  kind: 'sequential',
  min: 0,
  max: 10,
  mid: 5,
  low: '#000000',
  high: '#ffffff',
  neutral: '#808080',
  steps: [],
  levels: 0,
  curve: 'linear',
  ...over,
});

test('parseColor reads hex and rgb forms and nothing else', () => {
  expect(parseColor('#f80')).toEqual([255, 136, 0, 1]);
  expect(parseColor('#ff8800')).toEqual([255, 136, 0, 1]);
  expect(parseColor('#ff880080')?.[3]).toBeCloseTo(0.502, 2);
  expect(parseColor('rgb(10, 20, 30)')).toEqual([10, 20, 30, 1]);
  expect(parseColor('rgba(10 20 30 / 0.5)')).toEqual([10, 20, 30, 0.5]);
  expect(parseColor('rgb(100% 0% 50%)')).toEqual([255, 0, 128, 1]);
  expect(parseColor('var(--ml-accent)')).toBeNull();
  expect(parseColor('red')).toBeNull();
  expect(parseColor('#12')).toBeNull();
  expect(parseColor('')).toBeNull();
});

test('mixColors interpolates readable colours exactly, alpha included', () => {
  expect(mixColors('#000000', '#ffffff', 0)).toBe('#000000');
  expect(mixColors('#000000', '#ffffff', 1)).toBe('#ffffff');
  expect(mixColors('#000000', '#ffffff', 0.5)).toBe('rgba(128, 128, 128, 1)');
  expect(mixColors('rgba(0,0,0,0)', '#ff0000', 0.5)).toBe('rgba(128, 0, 0, 0.5)');
  expect(mixColors('#000000', '#ffffff', 2)).toBe('#ffffff');
  expect(mixColors('#000000', '#ffffff', Number.NaN)).toBe('#000000');
});

test('mixColors hands anything else to the browser with color-mix', () => {
  expect(mixColors('var(--a)', '#ffffff', 0.25)).toBe('color-mix(in srgb, #ffffff 25%, var(--a))');
  expect(mixColors('#000', 'var(--b)', 0.5)).toBe('color-mix(in srgb, var(--b) 50%, #000)');
});

test('fade scales the alpha', () => {
  expect(fade('#ff0000', 0.5)).toBe('rgba(255, 0, 0, 0.5)');
  expect(fade('rgba(255,0,0,0.5)', 0.5)).toBe('rgba(255, 0, 0, 0.25)');
  expect(fade('var(--ml-accent)', 0.18)).toBe(
    'color-mix(in srgb, var(--ml-accent) 18%, transparent)',
  );
  expect(fade('#ff0000', 5)).toBe('rgba(255, 0, 0, 1)');
});

test('curves keep both ends and lift the middle', () => {
  expect(curved(0, 'sqrt')).toBe(0);
  expect(curved(1, 'sqrt')).toBe(1);
  expect(curved(0.25, 'sqrt')).toBeCloseTo(0.5, 6);
  expect(curved(0, 'log')).toBe(0);
  expect(curved(1, 'log')).toBeCloseTo(1, 6);
  expect(curved(0.1, 'log')).toBeGreaterThan(0.1);
  expect(curved(0.4, 'linear')).toBe(0.4);
  expect(curved(2, 'linear')).toBe(1);
  expect(curved(-1, 'sqrt')).toBe(0);
});

test('quantize snaps to flat levels and keeps both ends', () => {
  expect(quantize(0, 5)).toBe(0);
  expect(quantize(0.19, 5)).toBe(0);
  expect(quantize(0.2, 5)).toBe(0.25);
  expect(quantize(0.99, 5)).toBe(1);
  expect(quantize(1, 5)).toBe(1);
  expect(quantize(0.37, 0)).toBe(0.37);
  expect(quantize(0.37, 1)).toBe(0.37);
  expect(quantize(0.6, 2)).toBe(1);
});

test('buildScale takes the data range, a mid of 0 when it crosses 0, and orders steps', () => {
  const a = buildScale({ kind: 'sequential', low: 'a', high: 'b', neutral: 'n' }, 2, 10);
  expect([a.min, a.max, a.mid]).toEqual([2, 10, 6]);
  const b = buildScale({ kind: 'diverging', low: 'a', high: 'b', neutral: 'n' }, -5, 10);
  expect(b.mid).toBe(0);
  const c = buildScale(
    { kind: 'sequential', min: 8, max: 1, low: 'a', high: 'b', neutral: 'n' },
    2,
    10,
  );
  expect([c.min, c.max]).toEqual([1, 8]);
  const d = buildScale({ kind: 'diverging', mid: 99, low: 'a', high: 'b', neutral: 'n' }, 0, 10);
  expect(d.mid).toBe(10);
  const e = buildScale(
    {
      kind: 'steps',
      low: 'a',
      high: 'b',
      neutral: 'n',
      steps: [
        { from: 10, color: 'y' },
        { from: Number.NaN, color: 'z' },
        { from: 0, color: 'x' },
      ],
    },
    null,
    null,
  );
  expect(e.steps.map((s) => s.color)).toEqual(['x', 'y']);
  expect([e.min, e.max]).toEqual([0, 1]);
});

test('a sequential scale goes from the low colour at the lowest value to the high colour at the highest', () => {
  const s = seq();
  expect(colorAt(s, 0)).toBe('#000000');
  expect(colorAt(s, 10)).toBe('#ffffff');
  expect(colorAt(s, 5)).toBe('rgba(128, 128, 128, 1)');
  expect(colorAt(s, -50)).toBe('#000000');
  expect(colorAt(s, 50)).toBe('#ffffff');
  expect(fraction(s, 2.5)).toBe(0.25);
});

test('a sequential scale of one value shows the strong colour', () => {
  const s = seq({ min: 4, max: 4 });
  expect(colorAt(s, 4)).toBe('#ffffff');
});

test('discrete levels use flat colours', () => {
  const s = seq({ levels: 3 });
  expect(colorAt(s, 0)).toBe('#000000');
  expect(colorAt(s, 3)).toBe('#000000');
  expect(colorAt(s, 4)).toBe('rgba(128, 128, 128, 1)');
  expect(colorAt(s, 9.9)).toBe('#ffffff');
  expect(new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => colorAt(s, v))).size).toBe(3);
});

test('a diverging scale is neutral at the midpoint and strongest at the ends', () => {
  const s = seq({
    kind: 'diverging',
    min: 0,
    max: 20,
    mid: 10,
    low: '#0000ff',
    high: '#ff0000',
    neutral: '#808080',
  });
  expect(colorAt(s, 10)).toBe('#808080');
  expect(colorAt(s, 0)).toBe('#0000ff');
  expect(colorAt(s, 20)).toBe('#ff0000');
  expect(colorAt(s, 15)).toBe('rgba(192, 64, 64, 1)');
  expect(colorAt(s, 5)).toBe('rgba(64, 64, 192, 1)');
  expect(fraction(s, 10)).toBe(0);
  expect(fraction(s, 15)).toBe(0.5);
  expect(fraction(s, 5)).toBe(0.5);
});

test('a diverging scale whose midpoint is its end does not divide by zero', () => {
  const s = seq({
    kind: 'diverging',
    min: 0,
    max: 10,
    mid: 10,
    low: '#0000ff',
    high: '#ff0000',
    neutral: '#808080',
  });
  expect(colorAt(s, 10)).toBe('#808080');
  expect(colorAt(s, 0)).toBe('#0000ff');
  expect(Number.isFinite(fraction(s, 12))).toBe(true);
});

test('steps pick the highest step at or below the value', () => {
  const s = seq({
    kind: 'steps',
    steps: [
      { from: 0, color: 'a' },
      { from: 10, color: 'b' },
      { from: 20, color: 'c' },
    ],
  });
  expect(colorAt(s, -1)).toBe('#808080');
  expect(colorAt(s, 0)).toBe('a');
  expect(colorAt(s, 9.99)).toBe('a');
  expect(colorAt(s, 10)).toBe('b');
  expect(colorAt(s, 1000)).toBe('c');
  expect(fraction(s, 15)).toBe(0.5);
  expect(fraction(s, -1)).toBe(0);
});

test('a steps scale without steps colours nothing', () => {
  const s = seq({ kind: 'steps' });
  expect(colorAt(s, 3)).toBe('#808080');
  expect(fraction(s, 3)).toBe(0);
});

test('legendStops sample the scale from end to end', () => {
  const stops = legendStops(seq());
  expect(stops).toHaveLength(11);
  expect(stops[0]).toEqual({ at: 0, color: '#000000' });
  expect(stops[10]).toEqual({ at: 1, color: '#ffffff' });
  const curve = legendStops(seq({ curve: 'sqrt' }));
  expect(curve[5].color).not.toBe(stops[5].color);
  expect(legendGradient(seq())).toMatch(/^linear-gradient\(90deg, #000000 0%, .* #ffffff 100%\)$/);
});

test('legendSwatches: steps, levels, nothing for smooth', () => {
  const f = (v: number) => `${v}!`;
  expect(
    legendSwatches(
      seq({
        kind: 'steps',
        steps: [
          { from: 0, color: 'a', label: 'low' },
          { from: 5, color: 'b' },
        ],
      }),
      f,
    ),
  ).toEqual([
    { color: 'a', label: 'low' },
    { color: 'b', label: '5!' },
  ]);
  expect(legendSwatches(seq({ levels: 3 }), f).map((s) => s.color)).toEqual([
    '#000000',
    'rgba(128, 128, 128, 1)',
    '#ffffff',
  ]);
  expect(
    legendSwatches(seq({ kind: 'diverging', levels: 3, low: '#0000ff', high: '#ff0000' }), f),
  ).toHaveLength(5);
  expect(legendSwatches(seq(), f)).toEqual([]);
});
