import { expect, test } from 'vitest';
import {
  co2Intensity,
  resolvePrices,
} from '@/features/lovelace/domain/lovelace-energy-stats-price.utils';
import type { StatsSources } from '@/features/lovelace/domain/lovelace-energy-stats-sources.utils';
import type { HassStates } from '@/features/lovelace/domain/lovelace-hass.model';

const states: HassStates = {
  'sensor.tariff': { entity_id: 'sensor.tariff', state: '0.31', attributes: {} },
  'sensor.sell': { entity_id: 'sensor.sell', state: '0.07', attributes: {} },
  'sensor.broken': { entity_id: 'sensor.broken', state: 'unavailable', attributes: {} },
  'sensor.neg': { entity_id: 'sensor.neg', state: '-0.2', attributes: {} },
  'sensor.dash_price': { entity_id: 'sensor.dash_price', state: '0.25', attributes: {} },
  'sensor.co2_g': {
    entity_id: 'sensor.co2_g',
    state: '230',
    attributes: { unit_of_measurement: 'g/kWh' },
  },
  'sensor.co2_kg': {
    entity_id: 'sensor.co2_kg',
    state: '0.4',
    attributes: { unit_of_measurement: 'kg/kWh' },
  },
};
const none: StatsSources = {
  solar: [],
  gridImport: [],
  gridExport: [],
  batteryOut: [],
  batteryIn: [],
  devices: [],
};
const dash: StatsSources = {
  ...none,
  importPrice: { entity: 'sensor.dash_price', fixed: 0.2 },
  exportPrice: { fixed: 0.08 },
};

test('the price entity wins over the fixed price and the dashboard', () => {
  expect(
    resolvePrices(
      { price_entity: 'sensor.tariff', price: 0.5, export_price_entity: 'sensor.sell' },
      dash,
      states,
    ),
  ).toEqual({ buy: 0.31, sell: 0.07 });
});

test('then the fixed price, then the Energy dashboard price', () => {
  expect(resolvePrices({ price: 0.4, export_price: 0.05 }, dash, states)).toEqual({
    buy: 0.4,
    sell: 0.05,
  });
  expect(resolvePrices({}, dash, states)).toEqual({ buy: 0.25, sell: 0.08 });
  expect(resolvePrices({}, none, states)).toEqual({ buy: null, sell: null });
});

test('an unavailable or negative price entity falls through to the next source', () => {
  expect(resolvePrices({ price_entity: 'sensor.broken', price: 0.4 }, none, states).buy).toBe(0.4);
  expect(resolvePrices({ price_entity: 'sensor.neg' }, dash, states).buy).toBe(0.25);
  expect(resolvePrices({ price_entity: 'sensor.missing' }, none, states).buy).toBeNull();
  expect(resolvePrices({ price: -1 }, none, states).buy).toBeNull();
});

test('CO2 intensity: entity in grams or kilograms, else the factor', () => {
  expect(co2Intensity({ co2_entity: 'sensor.co2_g' }, states)).toBe(230);
  expect(co2Intensity({ co2_entity: 'sensor.co2_kg' }, states)).toBeCloseTo(400, 9);
  expect(co2Intensity({ co2_entity: 'sensor.broken', co2_factor: 180 }, states)).toBe(180);
  expect(co2Intensity({ co2_factor: 0 }, states)).toBe(0);
  expect(co2Intensity({}, states)).toBeNull();
});
