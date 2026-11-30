import { expect, test } from 'vitest';
import {
  convertValue,
  countDecimals,
  displayNumber,
  gaugeRange,
  parseStateMap,
  readValue,
  transformNumber,
} from '@/features/lovelace/domain/lovelace-gauge-value.utils';

const st = (state: string, attributes: Record<string, unknown> = {}) => ({
  entity_id: 'sensor.x',
  state,
  attributes,
});

test('readValue reads a number with its unit', () => {
  expect(readValue(st('21.5', { unit_of_measurement: '°C' }))).toEqual({
    value: 21.5,
    unit: '°C',
    gone: false,
  });
  expect(readValue(st('1,5')).value).toBe(1.5);
});

test('readValue reports unavailable, unknown and missing entities as gone', () => {
  expect(readValue(st('unavailable')).gone).toBe(true);
  expect(readValue(st('unknown')).value).toBeNull();
  expect(readValue(undefined).gone).toBe(true);
  expect(readValue(st('')).gone).toBe(true);
});

test('readValue keeps text states as text', () => {
  const r = readValue(st('heating'));
  expect(r.value).toBeNull();
  expect(r.text).toBe('heating');
  expect(r.gone).toBe(false);
});

test('readValue maps text states to numbers', () => {
  const map = parseStateMap([
    { state: 'Low', value: 10, label: 'Low tank' },
    { state: 'high', value: '90' },
    { state: 'bad' },
  ]);
  expect(map).toHaveLength(2);
  expect(readValue(st('low'), { map })).toMatchObject({ value: 10, text: 'Low tank' });
  expect(readValue(st('HIGH'), { map }).value).toBe(90);
});

test('readValue reads an attribute, and a template result over both', () => {
  expect(readValue(st('on', { battery: 64 }), { attribute: 'battery', unit: '%' })).toEqual({
    value: 64,
    unit: '%',
    gone: false,
  });
  expect(readValue(st('on'), { attribute: 'missing' }).gone).toBe(true);
  expect(
    readValue(st('on', { battery: 64 }), { attribute: 'battery', valueText: '12' }).value,
  ).toBe(12);
  expect(readValue(undefined, { valueText: '7' }).value).toBe(7);
  expect(readValue(st('5'), { valueText: '  ' }).value).toBe(5);
});

test('readValue converts, scales and offsets', () => {
  expect(readValue(st('1500', { unit_of_measurement: 'W' }), { convert: 'w_to_kw' })).toEqual({
    value: 1.5,
    unit: 'kW',
    gone: false,
  });
  expect(readValue(st('10', { unit_of_measurement: '°C' }), { convert: 'c_to_f' }).value).toBe(50);
  expect(readValue(st('10'), { scale: 2, offset: 1 }).value).toBe(21);
  expect(readValue(st('0.5'), { convert: 'fraction_to_percent', unit: 'pct' })).toMatchObject({
    value: 50,
    unit: 'pct',
  });
});

test('convertValue is the identity for none and unknown kinds', () => {
  expect(convertValue(3, 'none', 'W')).toEqual({ v: 3, unit: 'W' });
  expect(convertValue(3, 'bogus', 'W')).toEqual({ v: 3, unit: 'W' });
  expect(convertValue(212, 'f_to_c', '').v).toBe(100);
  expect(convertValue(7200, 'seconds_to_hours', '').v).toBe(2);
});

test('displayNumber and countDecimals pick sensible decimals', () => {
  expect(displayNumber(1234.567, 0, 'en')).toBe('1,235');
  expect(displayNumber(null)).toBe('');
  expect(displayNumber(NaN)).toBe('');
  expect(countDecimals(100, undefined)).toBe(0);
  expect(countDecimals(21.5, undefined)).toBe(1);
  expect(countDecimals(0.123, undefined)).toBe(2);
  expect(countDecimals(5, 3)).toBe(3);
  expect(countDecimals(5, 99)).toBe(6);
});

test('gaugeRange uses config, then attributes, then 0..100, and repairs bad ranges', () => {
  expect(gaugeRange(10, 20)).toEqual({ min: 10, max: 20 });
  expect(gaugeRange(undefined, undefined, st('1', { min: 5, max: 9 }))).toEqual({ min: 5, max: 9 });
  expect(gaugeRange(undefined, undefined)).toEqual({ min: 0, max: 100 });
  expect(gaugeRange(5, 5)).toEqual({ min: 0, max: 100 });
  expect(gaugeRange(10, 0)).toEqual({ min: 0, max: 100 });
});

test('transformNumber applies conversion, multiplier and offset in that order', () => {
  expect(transformNumber(1000, { convert: 'w_to_kw', scale: 2, offset: 1 }, 'W')).toEqual({
    v: 3,
    unit: 'kW',
  });
  expect(transformNumber(4, {}, 'x')).toEqual({ v: 4, unit: 'x' });
});
