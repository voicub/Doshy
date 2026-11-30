import { expect, test } from 'vitest';
import {
  colorAtFraction,
  gradientStops,
  parseColor,
  parseThresholds,
  parseZones,
  presetZones,
  thresholdAt,
  zoneAt,
  zoneFractions,
} from '@/features/lovelace/domain/lovelace-gauge-zones.utils';

test('parseZones fills gaps, clamps, sorts and drops bad rows', () => {
  const z = parseZones(
    [
      { to: 30, color: 'green' },
      { to: 60, color: 'amber' },
      { from: 60, color: 'red' },
      { from: 5, to: 9 },
      'x',
      { from: 200, to: 300, color: 'blue' },
    ],
    0,
    100,
  );
  expect(z).toEqual([
    { from: 0, to: 30, color: 'green' },
    { from: 30, to: 60, color: 'amber' },
    { from: 60, to: 100, color: 'red' },
  ]);
  expect(parseZones(undefined, 0, 100)).toEqual([]);
  expect(parseZones([{ from: 0, to: 1, color: 'red' }], 5, 5)).toEqual([]);
});

test('parseZones takes numbers written as text and ignores NaN', () => {
  expect(
    parseZones(
      [
        { from: '10', to: '20', color: 'red' },
        { from: 'x', to: 'y', color: 'blue' },
      ],
      0,
      100,
    )[0],
  ).toEqual({ from: 10, to: 20, color: 'red' });
});

test('presetZones spreads a preset over the range', () => {
  const z = presetZones('green-red', 0, 200);
  expect(z).toHaveLength(3);
  expect(z[0].from).toBe(0);
  expect(z[2].to).toBe(200);
  expect(presetZones('nope', 0, 10)).toEqual([]);
  expect(presetZones(undefined, 0, 10)).toEqual([]);
  expect(presetZones('green-red', 5, 5)).toEqual([]);
});

test('zoneAt uses from inclusive, to exclusive and the last end', () => {
  const z = parseZones(
    [
      { from: 0, to: 50, color: 'a' },
      { from: 50, to: 100, color: 'b' },
    ],
    0,
    100,
  );
  expect(zoneAt(z, 49.9)?.color).toBe('a');
  expect(zoneAt(z, 50)?.color).toBe('b');
  expect(zoneAt(z, 100)?.color).toBe('b');
  expect(zoneAt(z, 101)).toBeUndefined();
  expect(zoneAt(z, NaN)).toBeUndefined();
  expect(zoneAt([], 5)).toBeUndefined();
});

test('zoneFractions and gradientStops are expressed in 0..1', () => {
  const z = parseZones(
    [
      { from: 20, to: 60, color: '#000000' },
      { from: 60, to: 80, color: '#ffffff' },
    ],
    0,
    100,
  );
  expect(zoneFractions(z, 0, 100)[0]).toEqual({ f0: 0.2, f1: 0.6, color: '#000000' });
  expect(gradientStops(z, 0, 100)).toEqual([
    { offset: 0, color: '#000000' },
    { offset: 0.2, color: '#000000' },
    { offset: 0.6, color: '#ffffff' },
    { offset: 1, color: '#ffffff' },
  ]);
  expect(gradientStops([], 0, 100)).toEqual([]);
});

test('parseColor reads hex and rgb only', () => {
  expect(parseColor('#fff')).toEqual([255, 255, 255]);
  expect(parseColor('#ff8000')).toEqual([255, 128, 0]);
  expect(parseColor('rgb(10, 20, 30)')).toEqual([10, 20, 30]);
  expect(parseColor('rgb(10 20 30 / .5)')).toEqual([10, 20, 30]);
  expect(parseColor('var(--x)')).toBeNull();
  expect(parseColor('red')).toBeNull();
});

test('colorAtFraction blends plain colours and steps otherwise', () => {
  const s = [
    { offset: 0, color: '#000000' },
    { offset: 1, color: '#ffffff' },
  ];
  expect(colorAtFraction(s, 0.5)).toBe('rgb(128,128,128)');
  expect(colorAtFraction(s, -3)).toBe('#000000');
  expect(colorAtFraction(s, 7)).toBe('#ffffff');
  expect(colorAtFraction(s, NaN)).toBe('#000000');
  expect(
    colorAtFraction(
      [
        { offset: 0, color: 'red' },
        { offset: 1, color: 'blue' },
      ],
      0.7,
    ),
  ).toBe('blue');
  expect(colorAtFraction([], 0.5)).toBe('');
});

test('thresholds pick the highest row at or below the value', () => {
  const t = parseThresholds([
    { value: 80, color: 'red' },
    { value: '50', color: 'amber' },
    { color: 'x' },
    { value: 'z' },
  ]);
  expect(t.map((x) => x.value)).toEqual([50, 80]);
  expect(thresholdAt(t, 49)).toBeUndefined();
  expect(thresholdAt(t, 50)?.color).toBe('amber');
  expect(thresholdAt(t, 1000)?.color).toBe('red');
  expect(thresholdAt(t, null)).toBeUndefined();
  expect(thresholdAt(t, NaN)).toBeUndefined();
  expect(parseThresholds('nope')).toEqual([]);
});
