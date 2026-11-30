import { expect, test } from 'vitest';
import {
  describeDelta,
  signed,
  toneOf,
} from '@/features/lovelace/domain/lovelace-gauge-delta.utils';

test('signed writes an explicit sign and no sign for zero', () => {
  expect(signed(3.25, 1, 'en')).toBe('+3.3');
  expect(signed(-1.5, 1, 'en')).toBe('-1.5');
  expect(signed(0)).toBe('0');
  expect(signed(0.0001, 1, 'en')).toBe('0');
});

test('toneOf follows what a rise means', () => {
  expect(toneOf('up', 'good')).toBe('good');
  expect(toneOf('down', 'good')).toBe('bad');
  expect(toneOf('up', 'bad')).toBe('bad');
  expect(toneOf('down', 'bad')).toBe('good');
  expect(toneOf('up', 'neutral')).toBe('neutral');
  expect(toneOf('flat', 'good')).toBe('neutral');
});

test('describeDelta formats percent, value and both', () => {
  expect(describeDelta(12, 10, { locale: 'en' })).toMatchObject({
    direction: 'up',
    text: '+20%',
    delta: 2,
    percent: 20,
  });
  expect(
    describeDelta(12, 10, { format: 'value', decimals: 1, unit: 'kWh', locale: 'en' })?.text,
  ).toBe('+2 kWh');
  expect(describeDelta(8, 10, { format: 'both', locale: 'en' })?.text).toBe('-2 (-20%)');
  expect(describeDelta(8, 10, { rise: 'good' })?.tone).toBe('bad');
});

test('describeDelta handles missing values, a zero base and tiny changes', () => {
  expect(describeDelta(null, 10)).toBeNull();
  expect(describeDelta(10, null)).toBeNull();
  expect(describeDelta(NaN, 10)).toBeNull();
  expect(describeDelta(5, 0, { locale: 'en' })).toMatchObject({
    percent: null,
    text: '+5',
    direction: 'up',
  });
  expect(describeDelta(5, 0, { format: 'percent', locale: 'en' })?.text).toBe('+5');
  expect(describeDelta(1000.0001, 1000)?.direction).toBe('flat');
});
