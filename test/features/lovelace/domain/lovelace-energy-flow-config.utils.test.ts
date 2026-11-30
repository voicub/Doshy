import { expect, test } from 'vitest';
import {
  hasEntities,
  parseFlowConfig,
} from '@/features/lovelace/domain/lovelace-energy-flow-config.utils';

test('defaults for an empty config', () => {
  const c = parseFlowConfig({ type: 'custom:doshy-energy-flow' });
  expect(c.source).toBe('entities');
  expect(c.layout).toBe('diagram');
  expect(c.unit).toBe('auto');
  expect(c.idleW).toBe(10);
  expect(c.maxPower).toBeUndefined();
  expect(c.consumersInHome).toBe(true);
  expect(c.stats).toEqual(['self_sufficiency', 'balance']);
  expect(c.particles).toBe(true);
  expect(c.maxParticles).toBe(60);
  expect(c.devices).toEqual([]);
  expect(hasEntities(c)).toBe(false);
});

test('nodes: entity, invert, second entities, soc and capacity only where they belong', () => {
  const c = parseFlowConfig({
    solar: { entity: 'sensor.s', invert: true },
    grid: { entity: 'sensor.g', export_entity: 'sensor.ge', soc_entity: 'sensor.no' },
    battery: {
      entity: 'sensor.b',
      charge_entity: 'sensor.bc',
      soc_entity: 'sensor.soc',
      capacity_kwh: 10,
    },
    ev: { entity: 'sensor.ev', soc_entity: 'sensor.evsoc', capacity_kwh: 5 },
  });
  expect(c.nodes.solar).toMatchObject({ entity: 'sensor.s', invert: true });
  expect(c.nodes.grid).toMatchObject({ entity: 'sensor.g', second: 'sensor.ge', soc: undefined });
  expect(c.nodes.battery).toMatchObject({
    second: 'sensor.bc',
    soc: 'sensor.soc',
    capacityKwh: 10,
  });
  expect(c.nodes.ev).toMatchObject({ soc: 'sensor.evsoc', capacityKwh: undefined });
  expect(c.nodes.home.entity).toBeUndefined();
  expect(hasEntities(c)).toBe(true);
});

test('a node with only a second entity counts as configured', () => {
  expect(hasEntities(parseFlowConfig({ grid: { export_entity: 'sensor.ge' } }))).toBe(true);
});

test('devices: strings and rows, capped at 8, rows without an entity dropped', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ entity: `sensor.d${i}`, name: `D${i}` }));
  const c = parseFlowConfig({ devices: [...rows, {}] });
  expect(c.devices).toHaveLength(8);
  const d = parseFlowConfig({
    devices: [
      'sensor.a',
      { entity: 'sensor.b', icon: 'mdi:x', color: '#fff', invert: true },
      { name: 'no entity' },
      7,
      null,
    ],
  });
  expect(d.devices).toEqual([
    { entity: 'sensor.a', name: undefined, icon: undefined, color: undefined, invert: false },
    { entity: 'sensor.b', name: undefined, icon: 'mdi:x', color: '#fff', invert: true },
  ]);
  expect(parseFlowConfig({ devices: 'x' }).devices).toEqual([]);
});

test('numbers are clamped to their range, bad types fall back to the default', () => {
  const c = parseFlowConfig({
    idle_threshold: 9999,
    particle_density: 0,
    particle_size: 99,
    speed: -1,
    max_particles: 1000,
    curve: 5,
    energy_devices_max: 99,
    decimals: 9,
  });
  expect(c.idleW).toBe(500);
  expect(c.density).toBe(0.25);
  expect(c.particleSize).toBe(2.5);
  expect(c.speed).toBe(0.25);
  expect(c.maxParticles).toBe(120);
  expect(c.curve).toBe(1);
  expect(c.energyDevicesMax).toBe(8);
  expect(c.decimals).toBe(4);
  const bad = parseFlowConfig({
    idle_threshold: 'x',
    particles: 'yes',
    layout: 'wheel',
    source: 3,
    unit: 'MW',
    show_edge_values: 'sometimes',
    max_power: -5,
  });
  expect(bad.idleW).toBe(10);
  expect(bad.particles).toBe(true);
  expect(bad.layout).toBe('diagram');
  expect(bad.source).toBe('entities');
  expect(bad.unit).toBe('auto');
  expect(bad.edgeValues).toBe('auto');
  expect(bad.maxPower).toBeUndefined();
});

test('choices are read as given', () => {
  const c = parseFlowConfig({
    layout: 'orbit',
    source: 'energy_dashboard',
    unit: 'kW',
    show_edge_values: 'always',
    max_power: 8000,
    stats: ['self_consumption', 'bogus'],
    particles: false,
    hide_idle: true,
    consumers_in_home: false,
  });
  expect(c).toMatchObject({
    layout: 'orbit',
    source: 'energy_dashboard',
    unit: 'kW',
    edgeValues: 'always',
    maxPower: 8000,
    particles: false,
    hideIdle: true,
    consumersInHome: false,
  });
  expect(c.stats).toEqual(['self_consumption']);
});
