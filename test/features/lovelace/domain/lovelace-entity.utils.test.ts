import { expect, test } from 'vitest';
import { attrText, brightnessPct, domainOf, entitiesOf, entityRefs, iconOf, lampIconOf, isGone, isOn, nameOf, numberOf, pickEntities, stateColor, stateLabel, supportsBrightness, unitOf } from '@/features/lovelace/domain/lovelace-entity.utils';
import { ent, statesOf } from '@test/support/lovelace-fixtures';

test('domain, gone, on', () => {
  expect(domainOf('light.kitchen')).toBe('light');
  expect(domainOf('nodot')).toBe('');
  expect(isGone(undefined)).toBe(true);
  expect(isGone(ent('a.b', 'unavailable'))).toBe(true);
  expect(isGone(ent('a.b', 'unknown'))).toBe(true);
  expect(isGone(ent('a.b', '0'))).toBe(false);
  expect(isOn(ent('light.a', 'on'))).toBe(true);
  expect(isOn(ent('cover.a', 'open'))).toBe(true);
  for (const s of ['off', 'closed', 'locked', 'idle', 'not_home', 'unavailable']) expect(isOn(ent('a.b', s)), s).toBe(false);
  expect(isOn(undefined)).toBe(false);
});

test('numbers from states and attributes', () => {
  expect(numberOf(ent('a.b', '12.5'))).toBe(12.5);
  expect(numberOf(ent('a.b', '12,5'))).toBe(12.5);
  expect(numberOf(ent('a.b', 'on'))).toBeNull();
  expect(numberOf(ent('a.b', ''))).toBeNull();
  expect(numberOf(ent('a.b', 'x', { level: 4 }), 'level')).toBe(4);
  expect(numberOf(ent('a.b', 'x', { level: true }), 'level')).toBeNull();
  expect(numberOf(ent('a.b', 'x', { level: null }), 'level')).toBeNull();
  expect(numberOf(undefined)).toBeNull();
  expect(numberOf(ent('a.b', 'Infinity'))).toBeNull();
});

test('names, units, attribute text', () => {
  expect(nameOf(ent('light.living_room', 'on', { friendly_name: 'Living' }))).toBe('Living');
  expect(nameOf(undefined, 'light.living_room')).toBe('living room');
  expect(unitOf(ent('a.b', '1', { unit_of_measurement: 'W' }))).toBe('W');
  expect(unitOf(undefined)).toBe('');
  expect(attrText(ent('a.b', '1', { x: '' }), 'x')).toBeUndefined();
});

test('brightness and dimming support', () => {
  expect(brightnessPct(ent('light.a', 'on', { brightness: 255 }))).toBe(100);
  expect(brightnessPct(ent('light.a', 'on', { brightness: 128 }))).toBe(50);
  expect(brightnessPct(ent('light.a', 'on'))).toBe(100);
  expect(brightnessPct(ent('light.a', 'off', { brightness: 200 }))).toBe(0);
  expect(supportsBrightness(ent('light.a', 'on', { supported_color_modes: ['onoff'] }))).toBe(false);
  expect(supportsBrightness(ent('light.a', 'on', { supported_color_modes: ['rgb'] }))).toBe(true);
  expect(supportsBrightness(ent('light.a', 'on', { brightness: 10 }))).toBe(true);
});

test('icons: own, device class, domain, fallback', () => {
  expect(iconOf(ent('sensor.a', '1', { icon: 'mdi:star' }))).toBe('mdi:star');
  expect(iconOf(ent('sensor.a', '1', { device_class: 'temperature' }))).toBe('mdi:thermometer');
  expect(iconOf(ent('light.a', 'on'))).toBe('mdi:lightbulb');
  expect(iconOf(undefined, 'weird.x')).toBe('mdi:shape');
});

test('a switch that drives a light gets a lamp, anything with an icon or another class of its own does not', () => {
  expect(iconOf(ent('switch.hall_light', 'on'))).toBe('mdi:ceiling-light');
  expect(iconOf(ent('switch.x1', 'on', { friendly_name: 'Desk Lamp' }))).toBe('mdi:lamp');
  expect(iconOf(ent('input_boolean.night_lights', 'on'))).toBe('mdi:ceiling-light');
  expect(lampIconOf(ent('switch.hall_light', 'on', { device_class: 'outlet' }))).toBe('mdi:ceiling-light');
  expect(lampIconOf(ent('switch.hall_light', 'on', { icon: 'mdi:star' }))).toBeUndefined();
  expect(lampIconOf(ent('switch.flight_mode', 'on'))).toBeUndefined();
  expect(lampIconOf(ent('light.hall_light', 'on'))).toBeUndefined();
  expect(iconOf(ent('switch.kettle', 'on'))).toBe('mdi:toggle-switch');
});

test('entity colour: a light shines its colour, a climate its action', () => {
  expect(stateColor(ent('light.a', 'on', { rgb_color: [255, 0, 0] }))).toBe('rgb(255 0 0)');
  expect(stateColor(ent('light.a', 'off'))).toBeNull();
  expect(stateColor(ent('climate.a', 'heat', { hvac_action: 'heating' }))).toBe('#ff8a3d');
  expect(stateColor(ent('climate.a', 'heat', { hvac_action: 'idle' }))).toBeNull();
  expect(stateColor(ent('sensor.a', '1'))).toBeNull();
  expect(stateColor(undefined)).toBeNull();
});

test('state in words', () => {
  expect(stateLabel(ent('sensor.a', '21.456', { unit_of_measurement: '°C' }))).toBe('21.5°C');
  expect(stateLabel(ent('light.a', 'on'))).toBe('On');
  expect(stateLabel(ent('a.b', 'not_home'))).toBe('Not home');
  expect(stateLabel(ent('a.b', 'unavailable'))).toBe('Unavailable');
  expect(stateLabel(undefined)).toBe('');
});

test('listing and picking entities', () => {
  const states = statesOf(ent('light.b', 'on'), ent('light.a', 'unavailable'), ent('sensor.t', '1', { device_class: 'temperature' }), ent('sensor.h', '2', { device_class: 'humidity' }));
  expect(entitiesOf({ states }, ['light'])).toEqual(['light.a', 'light.b']);
  expect(pickEntities({ states }, ['light'], 5)).toEqual(['light.b', 'light.a']);
  expect(pickEntities({ states }, ['light'], 1)).toEqual(['light.b']);
  expect(pickEntities({ states }, ['sensor'], 5, 'humidity')).toEqual(['sensor.h']);
});

test('entity references of a config list', () => {
  expect(entityRefs(['a.b', { entity: 'c.d', name: 'x' }, { name: 'y' }, 5, null])).toEqual(['a.b', 'c.d']);
  expect(entityRefs('a.b')).toEqual([]);
  expect(entityRefs(undefined)).toEqual([]);
});

test('rows of an entities list: ids and objects, nothing else', async () => {
  const { entityRows } = await import('@/features/lovelace/domain/lovelace-entity.utils');
  expect(entityRows(['a.b', { entity: 'c.d', name: 'x' }, { name: 'y' }, 5])).toEqual([{ entity: 'a.b' }, { entity: 'c.d', name: 'x' }]);
  expect(entityRows(undefined)).toEqual([]);
});
