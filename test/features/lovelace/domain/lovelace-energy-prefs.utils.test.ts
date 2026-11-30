import { expect, test } from 'vitest';
import {
  energyStatIds,
  parseEnergyPrefs,
  powerPairs,
  priceOfKind,
  resolvePrice,
  signedPowerIds,
  sourcesOfKind,
} from '@/features/lovelace/domain/lovelace-energy-prefs.utils';

const CURRENT = {
  energy_sources: [
    {
      type: 'solar',
      stat_energy_from: 'sensor.solar_energy',
      stat_rate: 'sensor.solar_power',
      config_entry_solar_forecast: null,
    },
    {
      type: 'grid',
      stat_energy_from: 'sensor.grid_in',
      stat_energy_to: 'sensor.grid_out',
      stat_cost: null,
      entity_energy_price: 'sensor.price',
      number_energy_price: null,
      stat_compensation: null,
      entity_energy_price_export: null,
      number_energy_price_export: 0.05,
      stat_rate: 'sensor.grid_power',
    },
    {
      type: 'battery',
      stat_energy_from: 'sensor.bat_out',
      stat_energy_to: 'sensor.bat_in',
      stat_rate: 'sensor.bat_power',
      stat_soc: 'sensor.bat_soc',
      capacity: 10.5,
    },
    {
      type: 'gas',
      stat_energy_from: 'sensor.gas',
      stat_cost: null,
      entity_energy_price: null,
      number_energy_price: 0.9,
    },
    {
      type: 'water',
      stat_energy_from: 'sensor.water',
      stat_cost: 'sensor.water_cost',
      entity_energy_price: null,
      number_energy_price: null,
    },
  ],
  device_consumption: [
    { stat_consumption: 'sensor.oven_energy', name: 'Oven', stat_rate: 'sensor.oven_power' },
    { stat_consumption: 'sensor.dish_energy', included_in_stat: 'sensor.oven_energy' },
  ],
};

const LEGACY = {
  energy_sources: [
    {
      type: 'grid',
      flow_from: [
        {
          stat_energy_from: 'sensor.a_in',
          stat_cost: 'sensor.a_cost',
          entity_energy_price: null,
          number_energy_price: 0.3,
        },
        {
          stat_energy_from: 'sensor.b_in',
          stat_cost: null,
          entity_energy_price: 'sensor.b_price',
          number_energy_price: null,
        },
      ],
      flow_to: [
        {
          stat_energy_to: 'sensor.a_out',
          stat_compensation: 'sensor.a_comp',
          entity_energy_price: 'sensor.sell',
          number_energy_price: null,
        },
      ],
      cost_adjustment_day: 0,
    },
  ],
  device_consumption: [],
};

test('reads the current shape: kinds, energy ids, power, devices', () => {
  const m = parseEnergyPrefs(CURRENT);
  expect(m.sources.map((s) => s.kind)).toEqual(['solar', 'grid', 'battery', 'gas', 'water']);
  expect(energyStatIds(m, 'solar', 'from')).toEqual(['sensor.solar_energy']);
  expect(energyStatIds(m, 'grid', 'from')).toEqual(['sensor.grid_in']);
  expect(energyStatIds(m, 'grid', 'to')).toEqual(['sensor.grid_out']);
  expect(energyStatIds(m, 'battery', 'to')).toEqual(['sensor.bat_in']);
  expect(signedPowerIds(m, 'grid')).toEqual([{ id: 'sensor.grid_power', invert: false }]);
  expect(sourcesOfKind(m, 'battery')[0]).toMatchObject({
    socEntity: 'sensor.bat_soc',
    capacityKwh: 10.5,
  });
  expect(m.devices).toEqual([
    {
      energy: 'sensor.oven_energy',
      name: 'Oven',
      power: 'sensor.oven_power',
      includedIn: undefined,
    },
    {
      energy: 'sensor.dish_energy',
      name: undefined,
      power: undefined,
      includedIn: 'sensor.oven_energy',
    },
  ]);
});

test('prices: entity or fixed, import and export, gas and water', () => {
  const m = parseEnergyPrefs(CURRENT);
  expect(priceOfKind(m, 'grid')).toEqual({ entity: 'sensor.price' });
  expect(priceOfKind(m, 'grid', 'export')).toEqual({ fixed: 0.05 });
  expect(priceOfKind(m, 'gas')).toEqual({ fixed: 0.9 });
  expect(priceOfKind(m, 'water')).toBeUndefined();
  expect(priceOfKind(m, 'solar')).toBeUndefined();
});

test('reads the legacy grid with flow_from and flow_to lists', () => {
  const m = parseEnergyPrefs(LEGACY);
  const grid = sourcesOfKind(m, 'grid')[0];
  expect(grid.energyFrom).toEqual(['sensor.a_in', 'sensor.b_in']);
  expect(grid.energyTo).toEqual(['sensor.a_out']);
  expect(grid.importPrice).toEqual({ fixed: 0.3 });
  expect(grid.exportPrice).toEqual({ entity: 'sensor.sell' });
  expect(grid.costStat).toBe('sensor.a_cost');
  expect(grid.compensationStat).toBe('sensor.a_comp');
});

test('power_config: single, inverted and from/to pairs', () => {
  const m = parseEnergyPrefs({
    energy_sources: [
      {
        type: 'grid',
        stat_energy_from: 'g',
        stat_energy_to: null,
        power_config: { stat_rate_inverted: 'sensor.g_inv' },
      },
      {
        type: 'battery',
        stat_energy_from: 'b1',
        stat_energy_to: 'b2',
        power_config: { stat_rate_from: 'sensor.dis', stat_rate_to: 'sensor.chg' },
      },
      { type: 'solar', stat_energy_from: 's', power_config: { stat_rate: 'sensor.s_p' } },
    ],
  });
  expect(signedPowerIds(m, 'grid')).toEqual([{ id: 'sensor.g_inv', invert: true }]);
  expect(signedPowerIds(m, 'battery')).toEqual([]);
  expect(powerPairs(m, 'battery')).toEqual([{ from: 'sensor.dis', to: 'sensor.chg' }]);
  expect(signedPowerIds(m, 'solar')).toEqual([{ id: 'sensor.s_p', invert: false }]);
});

test('stat_rate wins over power_config', () => {
  const m = parseEnergyPrefs({
    energy_sources: [
      {
        type: 'grid',
        stat_energy_from: 'g',
        stat_rate: 'sensor.norm',
        power_config: { stat_rate_inverted: 'sensor.raw' },
      },
    ],
  });
  expect(signedPowerIds(m, 'grid')).toEqual([{ id: 'sensor.norm', invert: false }]);
});

test('battery with per direction statistics', () => {
  const m = parseEnergyPrefs({
    energy_sources: [
      {
        type: 'battery',
        stat_energy_to_home: 'h',
        stat_energy_to_grid: 'g',
        stat_energy_from_grid: 'fg',
        stat_energy_from_solar: 'fs',
      },
    ],
  });
  expect(energyStatIds(m, 'battery', 'from')).toEqual(['h', 'g']);
  expect(energyStatIds(m, 'battery', 'to')).toEqual(['fg', 'fs']);
});

test('home source keeps its consumption statistic', () => {
  const m = parseEnergyPrefs({
    energy_sources: [{ type: 'home', stat_energy_to: 'sensor.house', stat_rate: 'sensor.house_p' }],
  });
  expect(energyStatIds(m, 'home', 'to')).toEqual(['sensor.house']);
  expect(signedPowerIds(m, 'home')).toEqual([{ id: 'sensor.house_p', invert: false }]);
});

test('garbage in gives an empty or partial model, never a throw', () => {
  expect(parseEnergyPrefs(null)).toEqual({ sources: [], devices: [] });
  expect(parseEnergyPrefs('x')).toEqual({ sources: [], devices: [] });
  expect(parseEnergyPrefs({ energy_sources: 5, device_consumption: {} })).toEqual({
    sources: [],
    devices: [],
  });
  const m = parseEnergyPrefs({
    energy_sources: [null, 4, { type: 'nuclear' }, { type: 'solar', stat_energy_from: '' }],
    device_consumption: [{}, { stat_consumption: '' }, null],
  });
  expect(m.sources).toHaveLength(1);
  expect(m.sources[0].energyFrom).toEqual([]);
  expect(m.devices).toEqual([]);
});

test('resolvePrice prefers a numeric entity state, then the fixed number', () => {
  const states: Record<string, string> = {
    'sensor.p': '0.25',
    'sensor.bad': 'unavailable',
    'sensor.empty': '',
  };
  const get = (id: string) => states[id];
  expect(resolvePrice({ entity: 'sensor.p', fixed: 1 }, get)).toBe(0.25);
  expect(resolvePrice({ entity: 'sensor.bad', fixed: 1 }, get)).toBe(1);
  expect(resolvePrice({ entity: 'sensor.empty' }, get)).toBeNull();
  expect(resolvePrice({ entity: 'sensor.missing' }, get)).toBeNull();
  expect(resolvePrice({ fixed: 0.4 }, get)).toBe(0.4);
  expect(resolvePrice(undefined, get)).toBeNull();
});
