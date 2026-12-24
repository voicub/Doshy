import { expect, test } from 'vitest';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  readingView,
  rowElementId,
  serviceElements,
  serviceEntityIds,
  serviceGroupConfigs,
  serviceItems,
  serviceState,
  uptimeSeconds,
} from '@/features/lovelace/domain/lovelace-services.utils';

const NOW = Date.parse('2026-06-01T12:00:00Z');
const ent = (id: string, state: string, attributes: Record<string, unknown> = {}): HassEntity => ({
  entity_id: id,
  state,
  attributes,
});

test('a status entity is running, stopped or unavailable in words', () => {
  expect(serviceState(ent('binary_sensor.a', 'on'))).toMatchObject({
    status: 'running',
    word: 'Running',
  });
  expect(serviceState(ent('binary_sensor.a', 'off'))).toMatchObject({
    status: 'stopped',
    word: 'Stopped',
  });
  expect(serviceState(ent('binary_sensor.a', 'unavailable'))).toMatchObject({
    status: 'unavailable',
    word: 'Unavailable',
  });
  expect(serviceState(undefined)).toMatchObject({ status: 'unavailable', word: 'Unavailable' });
  expect(serviceState(ent('sensor.a', 'unknown')).status).toBe('unavailable');
});

test('text and numeric status sensors are read, an unknown word is shown as it is', () => {
  expect(serviceState(ent('sensor.a', 'Running')).status).toBe('running');
  expect(serviceState(ent('sensor.a', 'paused')).status).toBe('stopped');
  expect(serviceState(ent('sensor.a', '12.5')).status).toBe('running');
  expect(serviceState(ent('sensor.a', 'pre_launch'))).toMatchObject({
    status: 'unavailable',
    word: 'Pre launch',
  });
});

test('on means a problem, off is fine, for a problem sensor', () => {
  expect(serviceState(ent('binary_sensor.a', 'on', { device_class: 'problem' }))).toMatchObject({
    status: 'stopped',
    word: 'Problem',
  });
  expect(serviceState(ent('binary_sensor.a', 'off', { device_class: 'problem' }))).toMatchObject({
    status: 'running',
    word: 'OK',
  });
});

test('an update entity as status is up to date or has an update; it never counts as down', () => {
  expect(serviceState(ent('update.a', 'on'))).toEqual({
    status: 'running',
    word: 'Update available',
    update: true,
  });
  expect(serviceState(ent('update.a', 'off'))).toEqual({
    status: 'running',
    word: 'Up to date',
    update: false,
  });
  expect(serviceState(ent('update.a', 'unavailable')).status).toBe('unavailable');
});

test('an update entity beside the status flags the row without changing its status', () => {
  const s = serviceState(ent('binary_sensor.a', 'on'), ent('update.a', 'on'));
  expect(s).toEqual({ status: 'running', word: 'Running', update: true });
  expect(serviceState(ent('binary_sensor.a', 'off'), ent('update.a', 'on')).status).toBe('stopped');
  expect(serviceState(ent('binary_sensor.a', 'on'), ent('update.a', 'off')).update).toBe(false);
});

test('uptime from a duration sensor in its unit and from a timestamp sensor', () => {
  expect(uptimeSeconds(ent('sensor.a', '90', { unit_of_measurement: 's' }), NOW)).toBe(90);
  expect(uptimeSeconds(ent('sensor.a', '2', { unit_of_measurement: 'h' }), NOW)).toBe(7200);
  expect(uptimeSeconds(ent('sensor.a', '1.5', { unit_of_measurement: 'd' }), NOW)).toBe(129600);
  expect(
    uptimeSeconds(ent('sensor.a', '2026-06-01T10:00:00Z', { device_class: 'timestamp' }), NOW),
  ).toBe(7200);
  expect(uptimeSeconds(ent('sensor.a', '2026-06-01 10:00:00+00:00'), NOW)).toBe(7200);
  expect(uptimeSeconds(ent('sensor.a', 'soon'), NOW)).toBeNull();
  expect(uptimeSeconds(ent('sensor.a', 'unavailable'), NOW)).toBeNull();
  expect(uptimeSeconds(undefined, NOW)).toBeNull();
});

test('percentage readings get a bar and a level; other units are plain text', () => {
  const pct = (v: string) =>
    readingView('cpu', ent('sensor.a', v, { unit_of_measurement: '%' }), NOW);
  expect(pct('12')).toEqual({ text: '12%', pct: 12, level: 'ok', gone: false });
  expect(pct('7.46').text).toBe('7.5%');
  expect(pct('80').level).toBe('warn');
  expect(pct('95').level).toBe('alert');
  expect(pct('140').pct).toBe(100);
  expect(readingView('disk', ent('sensor.a', '120', { unit_of_measurement: 'GiB' }), NOW)).toEqual({
    text: '120 GiB',
    pct: null,
    level: 'ok',
    gone: false,
  });
  expect(
    readingView('uptime', ent('sensor.a', '3700', { unit_of_measurement: 's' }), NOW).text,
  ).toBe('1h 01m');
});

test('a reading that reports nothing is a dash, never zero', () => {
  expect(readingView('cpu', ent('sensor.a', 'unavailable'), NOW)).toMatchObject({
    text: '-',
    gone: true,
    pct: null,
  });
  expect(readingView('cpu', undefined, NOW).gone).toBe(true);
  expect(readingView('uptime', ent('sensor.a', 'never'), NOW).gone).toBe(true);
});

test('items from ids and objects; rows without a usable entity are dropped', () => {
  expect(
    serviceItems([
      'binary_sensor.a',
      { entity: 'switch.b', name: 'B' },
      { name: 'x' },
      'bad id',
      7,
      null,
    ]),
  ).toEqual([{ entity: 'binary_sensor.a' }, { entity: 'switch.b', name: 'B' }]);
  expect(serviceItems(undefined)).toEqual([]);
});

test('groups keep their items; a group without any is dropped', () => {
  expect(
    serviceGroupConfigs([
      { name: 'Thor', icon: 'mdi:server', items: ['binary_sensor.a'] },
      { name: 'Empty', items: [] },
      { items: [{ entity: 'switch.b' }] },
      'nonsense',
    ]),
  ).toEqual([
    { name: 'Thor', icon: 'mdi:server', items: [{ entity: 'binary_sensor.a' }] },
    { name: undefined, icon: undefined, items: [{ entity: 'switch.b' }] },
  ]);
});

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

test('every entity of the config is watched, once per mention', () => {
  expect(serviceEntityIds(groups).sort()).toEqual(
    [
      'binary_sensor.a',
      'binary_sensor.b',
      'binary_sensor.c',
      'binary_sensor.d',
      'sensor.b_cpu',
      'sensor.b_up',
      'update.a',
      'update.fw',
    ].sort(),
  );
});

test('each row carries its own actions: its tap, else more info of the status entity', () => {
  const el = serviceElements([
    {
      items: [
        { entity: 'binary_sensor.a' },
        {
          entity: 'binary_sensor.b',
          tap_action: { action: 'navigate', navigation_path: '/x' },
          hold_action: { action: 'none' },
        },
      ],
    },
    { items: [{ entity: 'binary_sensor.c', double_tap_action: { action: 'more-info' } }] },
  ]);
  expect(rowElementId(2)).toBe('row-2');
  expect(el['row-0']).toEqual({ tap_action: { action: 'more-info' } });
  expect(el['row-1']).toEqual({
    tap_action: { action: 'navigate', navigation_path: '/x' },
    hold_action: { action: 'none' },
  });
  expect(el['row-2']).toEqual({
    tap_action: { action: 'more-info' },
    double_tap_action: { action: 'more-info' },
  });
});
