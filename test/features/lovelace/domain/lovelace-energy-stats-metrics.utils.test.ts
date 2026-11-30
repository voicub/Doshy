import { expect, test } from 'vitest';
import {
  chooseEnergyUnit,
  co2Grams,
  co2Text,
  deltaPercent,
  deltaText,
  energyCost,
  energyLabel,
  energyNumber,
  moneyText,
  percentText,
} from '@/features/lovelace/domain/lovelace-energy-stats-metrics.utils';

test('unit by size: small in Wh, normal in kWh, very large in MWh, or the chosen one', () => {
  expect(chooseEnergyUnit(0.4)).toEqual({ unit: 'Wh', perUnit: 0.001 });
  expect(chooseEnergyUnit(0)).toEqual({ unit: 'kWh', perUnit: 1 });
  expect(chooseEnergyUnit(35)).toEqual({ unit: 'kWh', perUnit: 1 });
  expect(chooseEnergyUnit(12_000)).toEqual({ unit: 'MWh', perUnit: 1000 });
  expect(chooseEnergyUnit(35, 'Wh')).toEqual({ unit: 'Wh', perUnit: 0.001 });
  expect(chooseEnergyUnit(Number.NaN)).toEqual({ unit: 'kWh', perUnit: 1 });
});

test('energy text scales and keeps sensible decimals', () => {
  expect(energyLabel(12.4, 'auto', 'en')).toBe('12.4 kWh');
  expect(energyLabel(0.64, 'auto', 'en')).toBe('640 Wh');
  expect(energyLabel(1480, 'auto', 'en')).toBe('1,480 kWh');
  expect(energyLabel(25_000, 'auto', 'en')).toBe('25 MWh');
  expect(energyLabel(3.456, 'kWh', 'en')).toBe('3.46 kWh');
  expect(energyLabel(3.456, 'kWh', 'en', 1)).toBe('3.5 kWh');
  expect(energyLabel(Number.NaN)).toBe('');
  expect(energyNumber(2500, 1000, 'en')).toBe('2.5');
});

test('cost: import times its price minus what the export earned', () => {
  expect(energyCost(10, 4, 0.3, 0.1)).toBeCloseTo(2.6, 9);
  expect(energyCost(10, 0, 0.3, null)).toBeCloseTo(3, 9);
  expect(energyCost(0, 5, null, 0.1)).toBeCloseTo(-0.5, 9);
  expect(energyCost(10, 4, null, null)).toBeNull();
});

test('money in a currency, with a plain fallback', () => {
  expect(moneyText(2.6, 'EUR', 'en')).toBe('€2.60');
  expect(moneyText(-0.5, 'USD', 'en')).toBe('-$0.50');
  expect(moneyText(2.6, undefined, 'en')).toBe('2.6');
  expect(moneyText(2.6, 'not a code', 'en')).toBe('2.6');
  expect(moneyText(Number.NaN, 'EUR')).toBe('');
});

test('CO2: grams from kWh and a factor, text in g, kg and t', () => {
  expect(co2Grams(10, 250)).toBe(2500);
  expect(co2Grams(-5, 250)).toBe(0);
  expect(co2Grams(5, -1)).toBe(0);
  expect(co2Text(850, 'en')).toBe('850 g');
  expect(co2Text(2500, 'en')).toBe('2.5 kg');
  expect(co2Text(12_400, 'en')).toBe('12.4 kg');
  expect(co2Text(1_200_000, 'en')).toBe('1.2 t');
  expect(co2Text(Number.NaN)).toBe('');
});

test('delta against the previous period', () => {
  expect(deltaPercent(110, 100)).toBeCloseTo(10, 9);
  expect(deltaPercent(75, 100)).toBeCloseTo(-25, 9);
  expect(deltaPercent(5, 0)).toBeNull();
  expect(deltaPercent(5, Number.NaN)).toBeNull();
  expect(deltaText(12.5, 'en')).toBe('+13%');
  expect(deltaText(-3.44, 'en')).toBe('-3.4%');
  expect(deltaText(0, 'en')).toBe('0%');
});

test('percent text clamps and drops nulls', () => {
  expect(percentText(0.834)).toBe('83%');
  expect(percentText(1.4)).toBe('100%');
  expect(percentText(-1)).toBe('0%');
  expect(percentText(null)).toBe('');
});
