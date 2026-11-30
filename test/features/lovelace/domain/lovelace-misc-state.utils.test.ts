import { expect, test } from 'vitest';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  batteryLevel,
  changedAt,
  entitiesOfDomain,
  isOpen,
  isOpeningEntity,
  isUnavailable,
  stateAgeMs,
} from '@/features/lovelace/domain/lovelace-misc-state.utils';

const st = (
  entity_id: string,
  state: string,
  attributes: Record<string, unknown> = {},
  last_changed?: string,
): HassEntity => ({ entity_id, state, attributes, last_changed });

test('battery level reads the attribute, then a battery sensor', () => {
  expect(batteryLevel(st('person.a', 'home', { battery_level: 31 }))).toBe(31);
  expect(
    batteryLevel(st('sensor.b', '12', { device_class: 'battery', unit_of_measurement: '%' })),
  ).toBe(12);
  expect(
    batteryLevel(st('sensor.t', '12', { device_class: 'temperature', unit_of_measurement: '°C' })),
  ).toBeNull();
  expect(batteryLevel(st('sensor.b', 'unavailable', { device_class: 'battery' }))).toBeNull();
  expect(batteryLevel(undefined)).toBeNull();
});

test('opening entities are door, window and garage binary sensors and such covers', () => {
  expect(isOpeningEntity(st('binary_sensor.d', 'on', { device_class: 'door' }))).toBe(true);
  expect(isOpeningEntity(st('binary_sensor.m', 'on', { device_class: 'motion' }))).toBe(false);
  expect(isOpeningEntity(st('cover.g', 'open', { device_class: 'garage' }))).toBe(true);
  expect(isOpeningEntity(st('cover.b', 'open', { device_class: 'blind' }))).toBe(false);
  expect(isOpeningEntity(undefined)).toBe(false);
});

test('open means on for a sensor and open for a cover', () => {
  expect(isOpen(st('binary_sensor.d', 'on', { device_class: 'door' }))).toBe(true);
  expect(isOpen(st('binary_sensor.d', 'off', { device_class: 'door' }))).toBe(false);
  expect(isOpen(st('cover.g', 'open', { device_class: 'garage' }))).toBe(true);
  expect(isOpen(st('cover.g', 'closed', { device_class: 'garage' }))).toBe(false);
  expect(isOpen(st('binary_sensor.m', 'on', { device_class: 'motion' }))).toBe(false);
});

test('state age is the time since last_changed and null without one', () => {
  const now = Date.parse('2026-01-01T12:00:00Z');
  expect(stateAgeMs(st('a.b', 'on', {}, '2026-01-01T11:30:00Z'), now)).toBe(30 * 60_000);
  expect(stateAgeMs(st('a.b', 'on', {}, '2026-01-01T13:00:00Z'), now)).toBe(0);
  expect(stateAgeMs(st('a.b', 'on'), now)).toBeNull();
  expect(changedAt(st('a.b', 'on', {}, 'nonsense'))).toBeUndefined();
});

test('unavailable is only the unavailable state', () => {
  expect(isUnavailable(st('a.b', 'unavailable'))).toBe(true);
  expect(isUnavailable(st('a.b', 'unknown'))).toBe(false);
  expect(isUnavailable(undefined)).toBe(false);
});

test('entities of a domain, all sorted or only the listed ones that exist', () => {
  const states = {
    'light.b': st('light.b', 'on'),
    'light.a': st('light.a', 'off'),
    'switch.x': st('switch.x', 'on'),
  };
  expect(entitiesOfDomain(states, 'light').map((e) => e.entity_id)).toEqual(['light.a', 'light.b']);
  expect(
    entitiesOfDomain(states, 'light', ['light.b', 'light.zzz']).map((e) => e.entity_id),
  ).toEqual(['light.b']);
});
