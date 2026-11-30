import { expect, test } from 'vitest';
import { parseFlowConfig } from '@/features/lovelace/domain/lovelace-energy-flow-config.utils';
import {
  buildNodes,
  isConsumer,
  nodeEntityIds,
  nodePower,
  statIdsNeeded,
} from '@/features/lovelace/domain/lovelace-energy-flow-sources.utils';
import { parseEnergyPrefs } from '@/features/lovelace/domain/lovelace-energy-prefs.utils';

const PREFS = parseEnergyPrefs({
  energy_sources: [
    { type: 'solar', stat_energy_from: 'sensor.solar_kwh', stat_rate: 'sensor.solar_w' },
    {
      type: 'grid',
      stat_energy_from: 'sensor.in_kwh',
      stat_energy_to: 'sensor.out_kwh',
      power_config: { stat_rate_inverted: 'sensor.grid_raw' },
    },
    {
      type: 'battery',
      stat_energy_from: 'sensor.bo',
      stat_energy_to: 'sensor.bi',
      power_config: { stat_rate_from: 'sensor.dis', stat_rate_to: 'sensor.chg' },
      stat_soc: 'sensor.soc',
      capacity: 10,
    },
    { type: 'gas', stat_energy_from: 'sensor.gas' },
  ],
  device_consumption: [
    { stat_consumption: 'sensor.oven_kwh', name: 'Oven', stat_rate: 'sensor.oven_w' },
    { stat_consumption: 'sensor.sub_kwh', included_in_stat: 'sensor.oven_kwh' },
    { stat_consumption: 'sensor.fridge_kwh' },
  ],
});

const keys = (c: Record<string, unknown>, prefs = null as typeof PREFS | null) =>
  buildNodes(parseFlowConfig(c), prefs).map((n) => n.key);

test('entities mode: only the configured nodes, in a stable order, devices last', () => {
  const nodes = buildNodes(
    parseFlowConfig({
      devices: [{ entity: 'sensor.d1' }],
      home: { entity: 'sensor.h' },
      grid: { entity: 'sensor.g' },
      solar: { entity: 'sensor.s' },
      ev: { entity: 'sensor.e' },
    }),
    PREFS,
  );
  expect(nodes.map((n) => n.key)).toEqual(['solar', 'grid', 'home', 'ev', 'device1']);
});

test('entities mode ignores the Energy dashboard', () => {
  expect(keys({ source: 'entities' }, PREFS)).toEqual([]);
});

test('energy_dashboard fills solar, grid, battery from the preferences and devices that were not set', () => {
  const nodes = buildNodes(parseFlowConfig({ source: 'energy_dashboard' }), PREFS);
  expect(nodes.map((n) => n.key)).toEqual(['solar', 'grid', 'battery', 'device1', 'device2']);
  expect(nodes.every((n) => n.fromDashboard)).toBe(true);
  const [solar, grid, battery, oven, fridge] = nodes;
  expect(solar.source.refs).toEqual([{ entity: 'sensor.solar_w', invert: false }]);
  expect(grid.source.refs).toEqual([{ entity: 'sensor.grid_raw', invert: true }]);
  expect(battery).toMatchObject({ soc: 'sensor.soc', capacityKwh: 10 });
  expect(battery.source).toMatchObject({ from: 'sensor.dis', to: 'sensor.chg' });
  expect(oven).toMatchObject({ name: 'Oven', entity: 'sensor.oven_w' });
  expect(fridge.source.stats).toEqual(['sensor.fridge_kwh']);
  expect(grid.source.stats).toEqual(['sensor.in_kwh']);
  expect(grid.source.statsTo).toEqual(['sensor.out_kwh']);
});

test('the config wins over the dashboard for a node it sets up, and devices set by hand replace the dashboard devices', () => {
  const nodes = buildNodes(
    parseFlowConfig({
      source: 'energy_dashboard',
      solar: { entity: 'sensor.mine' },
      devices: [{ entity: 'sensor.d' }],
    }),
    PREFS,
  );
  expect(nodes.map((n) => n.key)).toEqual(['solar', 'grid', 'battery', 'device1']);
  expect(nodes[0].source.refs).toEqual([{ entity: 'sensor.mine' }]);
  expect(nodes[0].fromDashboard).toBe(false);
  expect(nodes[3].entity).toBe('sensor.d');
});

test('dashboard devices: included ones are skipped, the count is capped, off switch works', () => {
  expect(
    keys({ source: 'energy_dashboard', energy_devices_max: 1 }, PREFS).filter((k) =>
      k.startsWith('device'),
    ),
  ).toEqual(['device1']);
  expect(
    keys({ source: 'energy_dashboard', energy_devices: false }, PREFS).filter((k) =>
      k.startsWith('device'),
    ),
  ).toEqual([]);
  expect(
    keys({ source: 'energy_dashboard', energy_devices_max: 0 }, PREFS).filter((k) =>
      k.startsWith('device'),
    ),
  ).toEqual([]);
});

test('no preferences yet (null) leaves only the configured nodes', () => {
  expect(keys({ source: 'energy_dashboard', home: { entity: 'sensor.h' } }, null)).toEqual([
    'home',
  ]);
});

test('grid and battery with a second entity read from and to', () => {
  const [grid, battery] = buildNodes(
    parseFlowConfig({
      grid: { entity: 'sensor.imp', export_entity: 'sensor.exp', invert: true },
      battery: { entity: 'sensor.dis', charge_entity: 'sensor.chg' },
    }),
    null,
  );
  expect(grid.source).toEqual({ refs: [], from: 'sensor.imp', to: 'sensor.exp', invert: true });
  expect(battery.source).toMatchObject({ from: 'sensor.dis', to: 'sensor.chg' });
});

test('kinds: only EV, heat pump, water heater and devices are consumers', () => {
  expect(['ev', 'heat_pump', 'water_heater', 'device'].every((k) => isConsumer(k as 'ev'))).toBe(
    true,
  );
  expect(['solar', 'grid', 'battery', 'home'].some((k) => isConsumer(k as 'solar'))).toBe(false);
});

test('entity ids to watch include refs, pairs and level entities, once', () => {
  const nodes = buildNodes(
    parseFlowConfig({
      grid: { entity: 'sensor.imp', export_entity: 'sensor.exp' },
      battery: { entity: 'sensor.b', soc_entity: 'sensor.soc' },
      solar: { entity: 'sensor.s' },
    }),
    null,
  );
  expect(nodeEntityIds(nodes).sort()).toEqual([
    'sensor.b',
    'sensor.exp',
    'sensor.imp',
    'sensor.s',
    'sensor.soc',
  ]);
});

test('statistics are needed only where no entity of the node reads', () => {
  const nodes = buildNodes(parseFlowConfig({ source: 'energy_dashboard' }), PREFS);
  const readsAll = () => 100;
  expect(statIdsNeeded(nodes, readsAll)).toEqual(['sensor.fridge_kwh']);
  const solarGone = (id: string) => (id === 'sensor.solar_w' ? null : 100);
  expect(statIdsNeeded(nodes, solarGone)).toEqual(['sensor.solar_kwh', 'sensor.fridge_kwh']);
  expect(statIdsNeeded([], readsAll)).toEqual([]);
});

test('nodePower reads the node source', () => {
  const [n] = buildNodes(parseFlowConfig({ solar: { entity: 'sensor.s' } }), null);
  expect(
    nodePower(
      n,
      () => 1234,
      () => null,
    ),
  ).toBe(1234);
  expect(
    nodePower(
      n,
      () => null,
      () => 5,
    ),
  ).toBeNull();
});
