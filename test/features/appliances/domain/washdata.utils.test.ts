import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import {
  baseOf,
  isWashLike,
  numberOf,
  washdataFamilies,
  washdataOf,
} from '@/features/appliances/domain/washdata.utils';
import { washView } from '@/features/appliances/domain/wash-view.utils';
import { e, toStates, B, real, NOW } from './wash.fixture';

test("the owner's real washing machine is found by its state sensor, named and anchored", () => {
  const fam = washdataFamilies(real());
  assert.equal(fam.length, 1);
  assert.equal(fam[0].base, B);
  assert.equal(fam[0].name, 'Washing Machine');
  assert.equal(fam[0].kind, 'washer');
  assert.equal(fam[0].anchor, `sensor.${B}_state`);
  assert.ok(
    fam[0].entities.includes(`button.${B}_mark_unloaded`) &&
      fam[0].entities.includes(`select.${B}_cycle_program`),
  );
  assert.ok(
    !fam[0].entities.some((x) => x.includes('_switch')),
    'the plug is not part of the family',
  );
});

test('every WashData entity of the family resolves to the device; the plug and strangers do not', () => {
  const s = real();
  for (const id of Object.keys(s).filter((k) => k.includes(`${B}_`) && !k.includes('_switch')))
    assert.equal(washdataOf(s, id)?.base, B, id);
  for (const id of [
    `switch.${B}_switch`,
    `sensor.${B}_switch_power`,
    `sensor.${B}_switch_energy`,
    `select.${B}_switch_indicator_mode`,
    'update.washdata',
    'light.kitchen',
    'sensor.outside_temperature',
  ]) {
    assert.equal(washdataOf(s, id), undefined, id);
  }
  assert.equal(washdataOf(s, undefined), undefined);
  assert.equal(
    washdataOf({}, `sensor.${B}_state`),
    undefined,
    'an entity id alone is not a device: the family must exist',
  );
});

test('baseOf takes the longest matching suffix and ignores other domains', () => {
  assert.equal(baseOf('sensor.a_b_last_cycle_energy'), 'a_b');
  assert.equal(baseOf('sensor.a_total_duration'), 'a');
  assert.equal(baseOf('binary_sensor.a_running'), 'a');
  assert.equal(baseOf('sensor.a_running'), undefined, 'running is a binary sensor');
  assert.equal(baseOf('sensor._state'), undefined);
  assert.equal(baseOf('sensor.state'), undefined);
  assert.equal(isWashLike('button.a_pause_cycle'), true);
  assert.equal(isWashLike('light.a_state'), false);
  assert.equal(isWashLike(undefined), false);
});

test('partial families count when three core entities exist; one or two stray sensors do not', () => {
  const s = toStates([
    e('sensor.dishwasher_state', 'running', { friendly_name: 'Dishwasher State' }),
    e('sensor.dishwasher_progress', '20'),
    e('binary_sensor.dishwasher_running', 'on'),
    e('sensor.download_progress', '50'), // someone else's progress sensor
    e('sensor.download_state', 'busy'),
    e('sensor.lonely_time_remaining', '5'),
  ]);
  assert.deepEqual(
    washdataFamilies(s).map((d) => d.base),
    ['dishwasher'],
  );
  assert.equal(washdataOf(s, 'sensor.download_progress'), undefined);
  // no state sensor at all: still a device, anchored on what exists, named from another friendly name
  const noState = toStates([
    e('sensor.dryer_progress', '10', { friendly_name: 'Tumble Dryer Progress' }),
    e('sensor.dryer_time_remaining', '30', { friendly_name: 'Tumble Dryer Time Remaining' }),
    e('binary_sensor.dryer_running', 'on'),
  ]);
  const [d] = washdataFamilies(noState);
  assert.equal(d.name, 'Tumble Dryer');
  assert.equal(d.kind, 'dryer');
  assert.ok(noState[d.anchor]);
  assert.equal(
    washView(noState, 'dryer', NOW).state,
    'running',
    'no state sensor: the running sensor decides',
  );
});

test('an appliance whose entities are all unavailable is still listed, and reads as not reporting', () => {
  const s = real();
  for (const id of Object.keys(s))
    if (id.includes(`${B}_`) && !id.includes('_switch')) s[id] = { ...s[id], state: 'unavailable' };
  assert.equal(washdataFamilies(s).length, 1);
  const v = washView(s, B, NOW);
  assert.equal(v.state, 'unavailable');
  assert.equal(v.phase, 'off');
  assert.equal(v.running, false);
  assert.equal(v.progress, undefined);
  assert.deepEqual(
    Object.values(v.controls).filter(Boolean),
    [],
    'no control is offered while everything is unavailable',
  );
});

test('two appliances stay apart, and the kind comes from the name or what it reports', () => {
  const dish = (b: string, name: string, extra: [string, HAState][] = []) => [
    e(`sensor.${b}_state`, 'idle', { friendly_name: `${name} State` }),
    e(`sensor.${b}_progress`, '0'),
    e(`binary_sensor.${b}_running`, 'off'),
    ...extra,
  ];
  const s = toStates([
    ...dish('kitchen_dishwasher', 'Dishwasher'),
    ...dish('utility_dryer', 'Tumble Dryer'),
    ...dish('garden', 'Garden', [e('sensor.garden_pump_runs_last_24_h', '3')]),
    ...dish('hall', 'Hall', [e('sensor.hall_program', 'cotton_40')]),
    ...dish('wd', 'Washer Dryer'),
    ...dish('mystery', 'Mystery'),
  ]);
  const kinds = Object.fromEntries(washdataFamilies(s).map((d) => [d.base, d.kind]));
  assert.deepEqual(kinds, {
    kitchen_dishwasher: 'dishwasher',
    utility_dryer: 'dryer',
    garden: 'pump',
    hall: 'washer',
    wd: 'washer',
    mystery: 'other',
  });
  assert.deepEqual(
    washdataFamilies(s).map((d) => d.name),
    ['Dishwasher', 'Garden', 'Hall', 'Mystery', 'Tumble Dryer', 'Washer Dryer'],
  );
  const anti = toStates([
    ...dish('x1', 'Machine'),
    e('sensor.x1_state', 'anti_wrinkle', { friendly_name: 'Machine State' }),
  ]);
  assert.equal(washdataFamilies(anti)[0].kind, 'dryer');
});

test('numbers are parsed safely', () => {
  assert.equal(numberOf(undefined), undefined);
  for (const bad of ['unknown', 'unavailable', '', '  ', 'abc', 'None', 'NaN'])
    assert.equal(numberOf({ entity_id: 'sensor.x', state: bad, attributes: {} }), undefined, bad);
  assert.equal(numberOf({ entity_id: 'sensor.x', state: '0.046', attributes: {} }), 0.046);
  assert.equal(
    numberOf({ entity_id: 'sensor.x', state: '0', attributes: {} }),
    0,
    'zero is a reading',
  );
});
