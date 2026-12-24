import { expect, test } from 'vitest';
import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  attentionWords,
  countRows,
  levelOf,
  readingColumns,
  rowLabel,
  serviceGroups,
  shownReadings,
  summaryText,
  type ServiceGroup,
} from '@/features/lovelace/domain/lovelace-services-groups.utils';

const NOW = Date.parse('2026-06-01T12:00:00Z');
const ent = (id: string, state: string, attributes: Record<string, unknown> = {}): HassEntity => ({
  entity_id: id,
  state,
  attributes,
});
const states = (...list: HassEntity[]): HassStates =>
  Object.fromEntries(list.map((e) => [e.entity_id, e]));

const groups = [
  {
    name: 'Thor',
    items: [
      { entity: 'binary_sensor.b', name: 'Bravo', cpu: 'sensor.b_cpu', uptime: 'sensor.b_up' },
      { entity: 'binary_sensor.a', name: 'Alpha', update: 'update.a' },
      { entity: 'binary_sensor.c', name: 'Charlie', kind: 'vm' },
    ],
  },
  { name: 'Odin', items: [{ entity: 'update.fw' }, { entity: 'binary_sensor.d', kind: 'bogus' }] },
];
const world = states(
  ent('binary_sensor.a', 'on', { friendly_name: 'Alpha entity' }),
  ent('binary_sensor.b', 'off'),
  ent('binary_sensor.c', 'unavailable'),
  ent('binary_sensor.d', 'on', { friendly_name: 'Delta' }),
  ent('update.a', 'on'),
  ent('update.fw', 'off', { friendly_name: 'Firmware' }),
  ent('sensor.b_cpu', '20', { unit_of_measurement: '%' }),
  ent('sensor.b_up', '60', { unit_of_measurement: 's' }),
);

test('names, kinds, states and readings of the rows', () => {
  const [thor, odin] = serviceGroups(groups, world, {}, NOW);
  expect(thor.rows.map((r) => [r.name, r.kind, r.state.status, r.index])).toEqual([
    ['Bravo', 'service', 'stopped', 0],
    ['Alpha', 'service', 'running', 1],
    ['Charlie', 'vm', 'unavailable', 2],
  ]);
  expect(thor.rows[0].readings.cpu?.text).toBe('20%');
  expect(thor.rows[0].readings.uptime?.text).toBe('1m');
  expect(thor.rows[1].readings.cpu).toBeUndefined();
  expect(thor.rows[1].state.update).toBe(true);
  expect(odin.rows.map((r) => [r.name, r.kind])).toEqual([
    ['Firmware', 'app'],
    ['Delta', 'service'],
  ]);
});

test('sort by name, down first, both; the index stays the config position', () => {
  const names = (g: ServiceGroup) => g.rows.map((r) => r.name);
  expect(names(serviceGroups(groups, world, { sort: 'name' }, NOW)[0])).toEqual([
    'Alpha',
    'Bravo',
    'Charlie',
  ]);
  expect(names(serviceGroups(groups, world, { down_first: true }, NOW)[0])).toEqual([
    'Bravo',
    'Charlie',
    'Alpha',
  ]);
  const both = serviceGroups(groups, world, { sort: 'name', down_first: true }, NOW)[0];
  expect(names(both)).toEqual(['Bravo', 'Charlie', 'Alpha']);
  expect(both.rows.map((r) => r.index)).toEqual([0, 2, 1]);
});

test('show limits the readings; an empty or missing show means all', () => {
  expect(shownReadings(undefined)).toEqual(['cpu', 'memory', 'disk', 'uptime']);
  expect(shownReadings(['uptime', 'cpu'])).toEqual(['cpu', 'uptime']);
  expect(shownReadings(['nope'])).toEqual([]);
  const g = serviceGroups(groups, world, { show: ['cpu'] }, NOW)[0];
  expect(g.rows[0].readings.uptime).toBeUndefined();
  expect(g.rows[0].readings.cpu).toBeDefined();
  expect(readingColumns(serviceGroups(groups, world, {}, NOW))).toEqual(['cpu', 'uptime']);
});

test('the summary counts running services and says what needs attention', () => {
  const g = serviceGroups(groups, world, {}, NOW);
  const c = countRows(g.flatMap((x) => x.rows));
  expect(c).toEqual({ total: 5, running: 3, stopped: 1, unavailable: 1, updates: 1 });
  expect(summaryText(c)).toBe('3 of 5 running');
  expect(attentionWords(c)).toEqual([
    { text: '1 stopped', tone: 'bad' },
    { text: '1 unavailable', tone: 'gone' },
    { text: '1 update available', tone: 'warn' },
  ]);
  expect(levelOf(c)).toBe('alert');
  expect(levelOf({ ...c, stopped: 0 })).toBe('warn');
  expect(levelOf({ ...c, stopped: 0, unavailable: 0 })).toBe('ok');
  expect(
    attentionWords({ total: 2, running: 2, stopped: 0, unavailable: 0, updates: 2 })[0].text,
  ).toBe('2 updates available');
  expect(attentionWords({ total: 1, running: 1, stopped: 0, unavailable: 0, updates: 0 })).toEqual(
    [],
  );
});

test('the row sentence for a screen reader names state, update and readings', () => {
  const [thor] = serviceGroups(groups, world, {}, NOW);
  expect(rowLabel(thor.rows[0])).toBe('Bravo, Service, Stopped, CPU 20%, Uptime 1m');
  expect(rowLabel(thor.rows[1])).toBe('Alpha, Service, Running, Update available');
  expect(rowLabel(thor.rows[2])).toBe('Charlie, VM, Unavailable');
});
