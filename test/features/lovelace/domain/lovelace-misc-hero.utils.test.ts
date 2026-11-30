import { expect, test } from 'vitest';
import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  alarmInfo,
  countsSignature,
  firstOf,
  heroCounts,
} from '@/features/lovelace/domain/lovelace-misc-hero.utils';

const st = (
  entity_id: string,
  state: string,
  attributes: Record<string, unknown> = {},
): HassEntity => ({ entity_id, state, attributes });
const states = (...list: HassEntity[]): HassStates =>
  Object.fromEntries(list.map((e) => [e.entity_id, e]));

const HOUSE = states(
  st('person.a', 'home'),
  st('person.b', 'not_home'),
  st('person.c', 'home'),
  st('light.k', 'on'),
  st('light.l', 'off'),
  st('light.m', 'on'),
  st('light.n', 'unavailable'),
  st('binary_sensor.front', 'on', { device_class: 'door' }),
  st('binary_sensor.win', 'off', { device_class: 'window' }),
  st('binary_sensor.motion', 'on', { device_class: 'motion' }),
  st('cover.garage', 'open', { device_class: 'garage' }),
);

test('counts people home, lights on and open doors', () => {
  expect(heroCounts(HOUSE)).toEqual({
    people: 2,
    peopleTotal: 3,
    lights: 2,
    lightsTotal: 4,
    doors: 2,
    doorsTotal: 3,
  });
});

test('counts can be limited to listed entities, unknown ids ignored', () => {
  const c = heroCounts(HOUSE, {
    lights: ['light.k', 'light.l', 'light.nope'],
    doors: ['binary_sensor.win'],
    people: ['person.b'],
  });
  expect(c).toEqual({
    people: 0,
    peopleTotal: 1,
    lights: 1,
    lightsTotal: 2,
    doors: 0,
    doorsTotal: 1,
  });
});

test('an empty house counts zero', () => {
  expect(heroCounts({})).toEqual({
    people: 0,
    peopleTotal: 0,
    lights: 0,
    lightsTotal: 0,
    doors: 0,
    doorsTotal: 0,
  });
});

test('the signature changes with the counts and the extras', () => {
  const a = countsSignature(heroCounts(HOUSE), ['21.5']);
  expect(a).toBe(countsSignature(heroCounts(HOUSE), ['21.5']));
  expect(a).not.toBe(countsSignature(heroCounts(HOUSE), ['22']));
  expect(a).not.toBe(
    countsSignature(heroCounts({ ...HOUSE, 'light.l': st('light.l', 'on') }), ['21.5']),
  );
});

test('alarm states have words, a tone and an icon', () => {
  expect(alarmInfo(st('alarm_control_panel.a', 'armed_away'))).toMatchObject({
    label: 'Armed away',
    tone: 'safe',
  });
  expect(alarmInfo(st('alarm_control_panel.a', 'triggered')).tone).toBe('alert');
  expect(alarmInfo(st('alarm_control_panel.a', 'pending')).tone).toBe('warn');
  expect(alarmInfo(st('alarm_control_panel.a', 'disarmed')).tone).toBe('idle');
  expect(alarmInfo(st('alarm_control_panel.a', 'unavailable')).label).toBe('Unavailable');
  expect(alarmInfo(st('alarm_control_panel.a', 'armed_weird_mode')).label).toBe('armed weird mode');
  expect(alarmInfo(undefined).label).toBe('');
});

test('the first entity of a domain and device class', () => {
  const s = states(
    st('sensor.z', '1', { device_class: 'humidity' }),
    st('sensor.b_temp', '1', { device_class: 'temperature' }),
    st('sensor.a_temp', '1', { device_class: 'temperature' }),
  );
  expect(firstOf(s, 'sensor', 'temperature')).toBe('sensor.a_temp');
  expect(firstOf(s, 'sensor')).toBe('sensor.a_temp');
  expect(firstOf(s, 'alarm_control_panel')).toBeUndefined();
});
