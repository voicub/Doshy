import { expect, test } from 'vitest';
import { autoDecimals, celsiusOf, clamp, compactNumber, durationText, energyText, formatNumber, isEnergyUnit, isPowerUnit, powerText, toUnitTemp, toWattHours, toWatts, withUnit } from '@/features/lovelace/domain/lovelace-format.utils';

test('clamp and decimals', () => {
  expect(clamp(5, 0, 3)).toBe(3);
  expect(clamp(-1, 0, 3)).toBe(0);
  expect(autoDecimals(1234)).toBe(0);
  expect(autoDecimals(12.34)).toBe(1);
  expect(autoDecimals(1.234)).toBe(2);
});

test('formatNumber drops trailing zeros and survives non numbers', () => {
  expect(formatNumber(1.5, 2, 'en')).toBe('1.5');
  expect(formatNumber(1234.5678, 1, 'en')).toBe('1,234.6');
  expect(formatNumber(NaN)).toBe('');
  expect(formatNumber(Infinity)).toBe('');
  expect(formatNumber(2, undefined, 'en')).toBe('2');
});

test('compactNumber', () => {
  expect(compactNumber(0.5)).toBe('0.5');
  expect(compactNumber(12.34)).toBe('12.3');
  expect(compactNumber(150)).toBe('150');
  expect(compactNumber(1500)).toBe('1.5k');
  expect(compactNumber(25000)).toBe('25k');
  expect(compactNumber(3_400_000)).toBe('3.4M');
  expect(compactNumber(-2500)).toBe('-2.5k');
});

test('power and energy units convert, case tells mW from MW', () => {
  expect(toWatts(1.5, 'kW')).toBe(1500);
  expect(toWatts(2, 'W')).toBe(2);
  expect(toWatts(3, 'MW')).toBe(3_000_000);
  expect(toWatts(500, 'mW')).toBeCloseTo(0.5);
  expect(toWatts(1, '%')).toBeNull();
  expect(toWattHours(2, 'kWh')).toBe(2000);
  expect(toWattHours(1, 'MWh')).toBe(1_000_000);
  expect(toWattHours(1, 'W')).toBeNull();
  expect(isPowerUnit('kW')).toBe(true);
  expect(isPowerUnit('kWh')).toBe(false);
  expect(isEnergyUnit('Wh')).toBe(true);
});

test('power and energy text scale themselves', () => {
  expect(powerText(850, 'en')).toBe('850 W');
  expect(powerText(1480, 'en')).toBe('1.48 kW');
  expect(powerText(15000, 'en')).toBe('15 kW');
  expect(powerText(-1170, 'en')).toBe('-1.17 kW');
  expect(energyText(640, 'en')).toBe('640 Wh');
  expect(energyText(12400, 'en')).toBe('12.4 kWh');
  expect(energyText(3_100_000, 'en')).toBe('3.1 MWh');
});

test('values with units', () => {
  expect(withUnit(1500, 'W', undefined, 'en')).toBe('1.5 kW');
  expect(withUnit(2.5, 'kWh', undefined, 'en')).toBe('2.5 kWh');
  expect(withUnit(21.456, '°C', undefined, 'en')).toBe('21.5°C');
  expect(withUnit(40, '%', undefined, 'en')).toBe('40%');
  expect(withUnit(3, 'L/min', undefined, 'en')).toBe('3 L/min');
  expect(withUnit(3, '', undefined, 'en')).toBe('3');
});

test('temperatures and durations', () => {
  expect(celsiusOf(212, '°F')).toBe(100);
  expect(celsiusOf(20, '°C')).toBe(20);
  expect(toUnitTemp(100, '°F')).toBe(212);
  expect(durationText(42)).toBe('42s');
  expect(durationText(125)).toBe('2m');
  expect(durationText(3900)).toBe('1h 05m');
  expect(durationText(100000)).toBe('1d 3h');
  expect(durationText(-5)).toBe('0s');
});
