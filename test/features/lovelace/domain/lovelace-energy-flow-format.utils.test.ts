import { expect, test } from 'vitest';
import {
  batteryEta,
  percentText,
  powerParts,
} from '@/features/lovelace/domain/lovelace-energy-flow-format.utils';

test('auto unit: watts below 1000, kilowatts from there (by the rounded value), sign kept', () => {
  expect(powerParts(640)).toEqual({ num: '640', unit: 'W', text: '640 W' });
  expect(powerParts(1480)).toEqual({ num: '1.48', unit: 'kW', text: '1.48 kW' });
  expect(powerParts(999.6).unit).toBe('kW');
  expect(powerParts(999.4).text).toBe('999 W');
  expect(powerParts(12500).text).toBe('12.5 kW');
  expect(powerParts(-1500).text).toBe('-1.5 kW');
  expect(powerParts(0).text).toBe('0 W');
});

test('fixed units and decimals', () => {
  expect(powerParts(640, 'kW').text).toBe('0.64 kW');
  expect(powerParts(2500, 'W').text).toBe('2,500 W');
  expect(powerParts(1480, 'auto', 0).text).toBe('1 kW');
  expect(powerParts(640.456, 'W', 1).text).toBe('640.5 W');
});

test('tiny values and bad numbers become zero, not minus zero or NaN', () => {
  expect(powerParts(0.2, 'W').num).toBe('0');
  expect(powerParts(NaN).text).toBe('0 W');
  expect(powerParts(Infinity).text).toBe('0 W');
  expect(powerParts(-0.2, 'W').num).toBe('0');
});

test('percentText', () => {
  expect(percentText(0.724)).toBe('72%');
  expect(percentText(1.4)).toBe('100%');
  expect(percentText(-1)).toBe('0%');
  expect(percentText(null)).toBe('');
});

test('battery eta: time to full while charging, to empty while discharging', () => {
  const full = batteryEta(50, 10, -1000);
  expect(full).toMatchObject({ to: 'full', seconds: 5 * 3600, text: '5h 00m' });
  const empty = batteryEta(25, 10, 500);
  expect(empty).toMatchObject({ to: 'empty', seconds: 5 * 3600 });
});

test('battery eta is null when idle, unknown or nonsense', () => {
  expect(batteryEta(50, 10, 5)).toBeNull();
  expect(batteryEta(null, 10, 500)).toBeNull();
  expect(batteryEta(50, undefined, 500)).toBeNull();
  expect(batteryEta(50, 0, 500)).toBeNull();
  expect(batteryEta(150, 10, -1000)?.seconds).toBe(0);
  expect(batteryEta(-20, 10, 1000)?.seconds).toBe(0);
});
