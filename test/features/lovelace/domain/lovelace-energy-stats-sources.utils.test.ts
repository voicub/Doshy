import { expect, test } from 'vitest';
import { parseEnergyPrefs } from '@/features/lovelace/domain/lovelace-energy-prefs.utils';
import {
  allStatIds,
  hasEnergy,
  liveFlowInputs,
  liveReadings,
  refsOf,
  resolveSources,
} from '@/features/lovelace/domain/lovelace-energy-stats-sources.utils';

const prefs = parseEnergyPrefs({
  energy_sources: [
    { type: 'solar', stat_energy_from: 'sensor.solar_e', stat_rate: 'sensor.solar_w' },
    {
      type: 'grid',
      stat_energy_from: 'sensor.import_e',
      stat_energy_to: 'sensor.export_e',
      number_energy_price: 0.3,
      number_energy_price_export: 0.1,
      power_config: { stat_rate: 'sensor.grid_w' },
    },
    {
      type: 'battery',
      stat_energy_from: 'sensor.bat_out_e',
      stat_energy_to: 'sensor.bat_in_e',
      power_config: { stat_rate_from: 'sensor.bat_dis_w', stat_rate_to: 'sensor.bat_chg_w' },
    },
  ],
  device_consumption: [
    { stat_consumption: 'sensor.hp_e', name: 'Heat pump', stat_rate: 'sensor.hp_w' },
    { stat_consumption: 'sensor.hp_floor_e', included_in_stat: 'sensor.hp_e' },
    { stat_consumption: 'sensor.dryer_e' },
  ],
});

test('refsOf reads ids and rows, drops duplicates and junk', () => {
  expect(
    refsOf(['sensor.a', { entity: 'sensor.b', name: 'B' }, 'sensor.a', 5, null, { entity: 3 }, '']),
  ).toEqual([{ id: 'sensor.a' }, { id: 'sensor.b', name: 'B' }]);
  expect(refsOf('sensor.a')).toEqual([]);
  expect(refsOf(undefined)).toEqual([]);
});

test('energy_dashboard: only the preferences, nested devices left out', () => {
  const s = resolveSources({ source: 'energy_dashboard', solar_entities: ['sensor.mine'] }, prefs);
  expect(s.solar).toEqual(['sensor.solar_e']);
  expect(s.gridImport).toEqual(['sensor.import_e']);
  expect(s.gridExport).toEqual(['sensor.export_e']);
  expect(s.batteryOut).toEqual(['sensor.bat_out_e']);
  expect(s.batteryIn).toEqual(['sensor.bat_in_e']);
  expect(s.devices.map((d) => d.id)).toEqual(['sensor.hp_e', 'sensor.dryer_e']);
  expect(s.importPrice).toEqual({ fixed: 0.3 });
  expect(s.exportPrice).toEqual({ fixed: 0.1 });
});

test('manual: only what the card names', () => {
  const s = resolveSources(
    {
      source: 'manual',
      solar_entities: ['sensor.mine'],
      device_entities: [{ entity: 'sensor.tv', name: 'TV' }],
    },
    prefs,
  );
  expect(s.solar).toEqual(['sensor.mine']);
  expect(s.gridImport).toEqual([]);
  expect(s.devices).toEqual([{ id: 'sensor.tv', name: 'TV' }]);
  expect(s.importPrice).toBeUndefined();
});

test('auto: the card list wins group by group, the preferences fill the gaps', () => {
  const s = resolveSources({ solar_entities: ['sensor.mine', 'sensor.mine2'] }, prefs);
  expect(s.solar).toEqual(['sensor.mine', 'sensor.mine2']);
  expect(s.gridImport).toEqual(['sensor.import_e']);
  expect(s.devices).toHaveLength(2);
});

test('without preferences only the card lists are used, and an empty setup has no energy', () => {
  const s = resolveSources({ grid_import_entities: ['sensor.g'] }, null);
  expect(s.gridImport).toEqual(['sensor.g']);
  expect(s.solar).toEqual([]);
  expect(hasEnergy(s)).toBe(true);
  expect(hasEnergy(resolveSources({}, null))).toBe(false);
  expect(hasEnergy(resolveSources({ source: 'energy_dashboard' }, null))).toBe(false);
});

test('allStatIds lists every statistic once', () => {
  const s = resolveSources(
    { solar_entities: ['sensor.x'], grid_import_entities: ['sensor.x'] },
    null,
  );
  expect(allStatIds(s)).toEqual(['sensor.x']);
});

const watts: Record<string, number> = {
  'sensor.solar_w': 3000,
  'sensor.grid_w': -500,
  'sensor.bat_dis_w': 0,
  'sensor.bat_chg_w': 800,
  'sensor.hp_w': 700,
};
const read = (id: string): number | null => (id in watts ? watts[id] : null);
const label = (id: string) => id;

test('live power from the preferences: signed grid, battery from a pair, devices with a power sensor', () => {
  const r = liveReadings({}, prefs, read, label);
  expect(r).not.toBeNull();
  expect(r?.solar).toBe(3000);
  expect(r?.grid).toBe(-500);
  expect(r?.battery).toBe(-800);
  expect(r?.devices).toEqual([{ id: 'sensor.hp_w', name: 'Heat pump', value: 700 }]);
  const inputs = liveFlowInputs(r!);
  expect(inputs).toEqual({
    solar: 3000,
    gridImport: 0,
    gridExport: 500,
    batteryOut: 0,
    batteryIn: 800,
  });
});

test('live power from the card: its sensors, with inversion, win over the preferences', () => {
  const r = liveReadings(
    {
      live_solar: 'sensor.solar_w',
      live_grid: 'sensor.grid_w',
      live_grid_invert: true,
      live_battery: 'sensor.bat_chg_w',
      live_battery_invert: true,
      live_devices: ['sensor.hp_w'],
    },
    prefs,
    read,
    (id) => `L:${id}`,
  );
  expect(r?.grid).toBe(500);
  expect(r?.battery).toBe(-800);
  expect(r?.devices).toEqual([{ id: 'sensor.hp_w', name: 'L:sensor.hp_w', value: 700 }]);
  expect(r?.ids).toContain('sensor.grid_w');
});

test('live power: nothing known gives null, a gone sensor counts as missing, negative device power as zero', () => {
  expect(liveReadings({}, null, read, label)).toBeNull();
  expect(liveReadings({ live_solar: 'sensor.gone' }, null, read, label)).toBeNull();
  const r = liveReadings(
    { live_solar: 'sensor.solar_w', live_devices: ['sensor.neg'] },
    null,
    (id) => (id === 'sensor.neg' ? -5 : read(id)),
    label,
  );
  expect(r?.grid).toBe(0);
  expect(r?.devices[0].value).toBe(0);
  expect(liveReadings({ source: 'manual' }, prefs, read, label)).toBeNull();
});
