import { expect, test } from 'vitest';
import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  agoText,
  applyNotificationMessage,
  buildTickerItems,
  fillText,
  sortTickerItems,
  stripMarkdown,
  worstSeverity,
  type TickerItem,
} from '@/features/lovelace/domain/lovelace-misc-ticker.utils';

const NOW = Date.parse('2026-06-01T12:00:00Z');
const ago = (min: number): string => new Date(NOW - min * 60_000).toISOString();
const st = (
  entity_id: string,
  state: string,
  attributes: Record<string, unknown> = {},
  last_changed = ago(5),
): HassEntity => ({
  entity_id,
  state,
  attributes: { friendly_name: entity_id.split('.')[1], ...attributes },
  last_changed,
});
const states = (...list: HassEntity[]): HassStates =>
  Object.fromEntries(list.map((e) => [e.entity_id, e]));
const item = (id: string, severity: TickerItem['severity'], since?: number): TickerItem => ({
  id,
  source: 'note',
  severity,
  message: id,
  template: false,
  since,
});

test('an alert row yields an item only while its condition holds', () => {
  const s = states(st('sensor.temp', '31'));
  const rows = [
    {
      entity: 'sensor.temp',
      operator: '>' as const,
      value: 30,
      message: 'Hot: {{ state }}',
      severity: 'critical',
    },
  ];
  const items = buildTickerItems(s, { alerts: rows, now: NOW });
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({
    source: 'alert',
    severity: 'critical',
    message: 'Hot: {{ state }}',
    template: true,
    entity: 'sensor.temp',
  });
  expect(buildTickerItems(states(st('sensor.temp', '20')), { alerts: rows, now: NOW })).toEqual([]);
});

test('alert rows with a missing entity or a bad severity are tolerated', () => {
  const rows = [
    { entity: 'sensor.gone', operator: '>' as const, value: 1 },
    { entity: 'sensor.temp', operator: '>' as const, value: 1, severity: 'loud' },
  ];
  const items = buildTickerItems(states(st('sensor.temp', '5')), { alerts: rows, now: NOW });
  expect(items).toHaveLength(1);
  expect(items[0].severity).toBe('warning');
  expect(items[0].message).toBe('{{ name }}: {{ state }}');
});

test('unavailable entities in the list are reported, missing ones are not', () => {
  const s = states(st('sensor.a', 'unavailable'), st('sensor.b', '3'));
  const items = buildTickerItems(s, {
    entities: ['sensor.a', 'sensor.b', 'sensor.nope'],
    now: NOW,
  });
  expect(items.map((i) => i.id)).toEqual(['unavailable-sensor.a']);
  expect(items[0].message).toBe('a is unavailable');
  expect(
    buildTickerItems(s, { entities: ['sensor.a'], checkUnavailable: false, now: NOW }),
  ).toEqual([]);
});

test('low batteries are below the limit, critical under half of it', () => {
  const s = states(
    st('person.a', 'home', { battery_level: 15 }),
    st('person.b', 'home', { battery_level: 8 }),
    st('person.c', 'home', { battery_level: 80 }),
  );
  const items = buildTickerItems(s, {
    entities: ['person.a', 'person.b', 'person.c'],
    batteryBelow: 20,
    now: NOW,
  });
  expect(items.map((i) => [i.id, i.severity])).toEqual([
    ['battery-person.a', 'warning'],
    ['battery-person.b', 'critical'],
  ]);
  expect(items[0].message).toBe('Low battery: a (15%)');
  expect(buildTickerItems(s, { entities: ['person.a'], batteryBelow: 10, now: NOW })).toEqual([]);
  expect(buildTickerItems(s, { entities: ['person.a'], checkBattery: false, now: NOW })).toEqual(
    [],
  );
});

test('a door is reported once open longer than the limit, critical at six times it', () => {
  const door = (min: number) =>
    states(st('binary_sensor.front', 'on', { device_class: 'door' }, ago(min)));
  expect(
    buildTickerItems(door(5), { entities: ['binary_sensor.front'], openMinutes: 10, now: NOW }),
  ).toEqual([]);
  const mid = buildTickerItems(door(14), {
    entities: ['binary_sensor.front'],
    openMinutes: 10,
    now: NOW,
  });
  expect(mid[0]).toMatchObject({
    source: 'open',
    severity: 'warning',
    message: 'front has been open for 14m',
  });
  expect(
    buildTickerItems(door(70), { entities: ['binary_sensor.front'], openMinutes: 10, now: NOW })[0]
      .severity,
  ).toBe('critical');
  const closed = states(st('binary_sensor.front', 'off', { device_class: 'door' }, ago(300)));
  expect(buildTickerItems(closed, { entities: ['binary_sensor.front'], now: NOW })).toEqual([]);
});

test('texts can be replaced', () => {
  const s = states(st('sensor.a', 'unavailable'));
  expect(
    buildTickerItems(s, {
      entities: ['sensor.a'],
      texts: { unavailable: '{name} offline' },
      now: NOW,
    })[0].message,
  ).toBe('a offline');
  expect(fillText('{name}/{value}/{time}', { name: 'n', value: 3, time: '5m' })).toBe('n/3/5m');
});

test('static notes need text and keep their severity', () => {
  const items = buildTickerItems(
    {},
    {
      notes: [
        { text: 'Bins out' },
        { text: '' },
        { text: 'Water the plants', severity: 'warning' },
      ],
      now: NOW,
    },
  );
  expect(items.map((i) => [i.message, i.severity])).toEqual([
    ['Bins out', 'info'],
    ['Water the plants', 'warning'],
  ]);
});

test('notification messages replace, merge and remove', () => {
  let cur = applyNotificationMessage(
    {},
    { type: 'current', notifications: { a: { notification_id: 'a', message: 'one' } } },
  );
  expect(Object.keys(cur)).toEqual(['a']);
  cur = applyNotificationMessage(cur, {
    type: 'added',
    notifications: { b: { notification_id: 'b', message: 'two' } },
  });
  expect(Object.keys(cur)).toEqual(['a', 'b']);
  cur = applyNotificationMessage(cur, {
    type: 'updated',
    notifications: { a: { notification_id: 'a', message: 'uno' } },
  });
  expect(cur.a.message).toBe('uno');
  cur = applyNotificationMessage(cur, {
    type: 'removed',
    notifications: { a: { notification_id: 'a' } },
  });
  expect(Object.keys(cur)).toEqual(['b']);
  expect(applyNotificationMessage(cur, null)).toBe(cur);
  expect(applyNotificationMessage(cur, { type: 'weird' })).toBe(cur);
  expect(applyNotificationMessage(cur, { type: 'current', notifications: 5 })).toEqual({});
});

test('notifications become items with a flattened title and message', () => {
  const items = buildTickerItems(
    {},
    {
      notifications: [
        {
          notification_id: 'x',
          title: '**Update**',
          message: 'See [notes](http://a.b)\nnow',
          created_at: ago(3),
        },
      ],
      notificationSeverity: 'warning',
      now: NOW,
    },
  );
  expect(items[0]).toMatchObject({
    source: 'notification',
    severity: 'warning',
    message: 'Update: See notes now',
    notificationId: 'x',
    since: NOW - 3 * 60_000,
  });
  expect(stripMarkdown('# Hi\n\n`code` and _em_')).toBe('Hi code and em');
});

test('newest first keeps timeless items last and in order', () => {
  const sorted = sortTickerItems([
    item('none1', 'info'),
    item('old', 'critical', 100),
    item('new', 'info', 300),
    item('none2', 'info'),
  ]);
  expect(sorted.map((i) => i.id)).toEqual(['new', 'old', 'none1', 'none2']);
});

test('severity sort puts critical first then newest, and leaves the input alone', () => {
  const input = [
    item('a', 'info', 300),
    item('b', 'critical', 100),
    item('c', 'critical', 200),
    item('d', 'warning', 400),
  ];
  expect(sortTickerItems(input, 'severity').map((i) => i.id)).toEqual(['c', 'b', 'd', 'a']);
  expect(input.map((i) => i.id)).toEqual(['a', 'b', 'c', 'd']);
  expect(sortTickerItems([], 'severity')).toEqual([]);
});

test('worst severity and ago text', () => {
  expect(worstSeverity([])).toBe('info');
  expect(worstSeverity([item('a', 'info'), item('b', 'warning')])).toBe('warning');
  expect(worstSeverity([item('a', 'warning'), item('b', 'critical')])).toBe('critical');
  expect(agoText(undefined, NOW)).toBe('');
  expect(agoText(NOW - 20_000, NOW)).toBe('now');
  expect(agoText(NOW - 5 * 60_000, NOW)).toBe('5m');
  expect(agoText(NOW - 3 * 3600_000, NOW)).toBe('3h');
  expect(agoText(NOW - 50 * 3600_000, NOW)).toBe('2d');
  expect(agoText(NOW + 5000, NOW)).toBe('now');
});
