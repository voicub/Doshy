import { expect, test } from 'vitest';
import type { HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  convertUnit,
  countDecimals,
  emptyMessage,
  percentText,
  readRow,
  readRows,
  rowTapAction,
  rowsFromAttribute,
  splitUnit,
  unifyUnits,
  valueText,
} from '@/features/lovelace/domain/lovelace-shape-rows.utils';

const st = (id: string, state: string, attributes: Record<string, unknown> = {}) => ({
  entity_id: id,
  state,
  attributes,
});
const states: HassStates = {
  'sensor.a': st('sensor.a', '1500', { unit_of_measurement: 'W', friendly_name: 'A' }),
  'sensor.b': st('sensor.b', '2', { unit_of_measurement: 'kW' }),
  'sensor.c': st('sensor.c', 'unavailable', { unit_of_measurement: 'W' }),
  'sensor.d': st('sensor.d', '21', { unit_of_measurement: '°C', level: 7 }),
  'sensor.map': st('sensor.map', '1', {
    parts: { living_room: 3, kitchen: 1 },
    list: [{ name: 'x', value: 5, group: 'g' }, 4, { value: 'bad' }],
  }),
};

test('convertUnit converts power, energy and temperature and refuses mixed kinds', () => {
  expect(convertUnit(2, 'kW', 'W')).toBe(2000);
  expect(convertUnit(1500, 'W', 'kW')).toBe(1.5);
  expect(convertUnit(2, 'MWh', 'kWh')).toBe(2000);
  expect(convertUnit(100, '°C', '°F')).toBe(212);
  expect(convertUnit(5, 'W', 'kWh')).toBeNull();
  expect(convertUnit(5, 'W', '')).toBe(5);
  expect(convertUnit(5, 'ppm', 'ppm')).toBe(5);
});

test('unifyUnits puts mixed power into watts so rows add up', () => {
  const rows = ['sensor.a', 'sensor.b'].map((e, i) => readRow({ entity: e }, i, states));
  const u = unifyUnits(rows);
  expect(u.map((r) => r.value)).toEqual([1500, 2000]);
  expect(u.every((r) => r.unit === 'W')).toBe(true);
});

test('unifyUnits with a unit converts, keeps what cannot convert, skips null', () => {
  const rows = ['sensor.a', 'sensor.d', 'sensor.c'].map((e, i) =>
    readRow({ entity: e }, i, states),
  );
  const u = unifyUnits(rows, 'kW');
  expect(u[0].value).toBe(1.5);
  expect(u[1].value).toBe(21);
  expect(u[1].unit).toBe('kW');
  expect(u[2].value).toBeNull();
});

test('readRow reads state, attribute, fixed value and stacks', () => {
  expect(readRow({ entity: 'sensor.a' }, 0, states).value).toBe(1500);
  expect(readRow({ entity: 'sensor.d', attribute: 'level' }, 0, states).value).toBe(7);
  expect(readRow({ value: 12, name: 'Fixed' }, 0, states)).toMatchObject({
    value: 12,
    name: 'Fixed',
  });
  expect(readRow({ entity: 'sensor.c' }, 0, states).value).toBeNull();
  expect(readRow({ entity: 'sensor.none' }, 0, states).value).toBeNull();
  const stack = readRow(
    { name: 'Both', stack: ['sensor.a', { entity: 'sensor.b', color: 'red' }, 'sensor.c'] },
    0,
    states,
  );
  expect(stack.value).toBe(1502);
  expect(stack.parts).toHaveLength(2);
  expect(stack.parts?.[1].color).toBe('red');
  expect(readRow({ stack: ['sensor.c'] }, 0, states).value).toBeNull();
});

test('rowsFromAttribute reads maps, lists and rejects the rest', () => {
  const m = rowsFromAttribute(states['sensor.map'], 'parts');
  expect(m.map((r) => [r.name, r.value])).toEqual([
    ['living room', 3],
    ['kitchen', 1],
  ]);
  const l = rowsFromAttribute(states['sensor.map'], 'list');
  expect(l.map((r) => r.value)).toEqual([5, 4, null]);
  expect(l[0].group).toBe('g');
  expect(rowsFromAttribute(states['sensor.map'], 'missing')).toEqual([]);
  expect(rowsFromAttribute(undefined, 'parts')).toEqual([]);
  expect(rowsFromAttribute(states['sensor.map'], undefined)).toEqual([]);
});

test('readRows takes ids, objects, skips junk, falls back to attribute rows', () => {
  const rows = readRows({ entities: ['sensor.a', { entity: 'sensor.b' }, 5, null] }, states);
  expect(rows).toHaveLength(2);
  expect(readRows({ entity: 'sensor.map', attribute: 'parts' }, states)).toHaveLength(2);
  expect(readRows({}, states)).toEqual([]);
});

test('valueText and percentText format', () => {
  expect(valueText(1500, 'W')).toBe('1.5 kW');
  expect(valueText(null, 'W')).toBe('-');
  expect(valueText(Number.NaN, 'W')).toBe('-');
  expect(valueText(21.456, '°C', 1)).toBe('21.5°C');
  expect(valueText(3, '', 0)).toBe('3');
  expect(percentText(0.5)).toBe('50%');
  expect(percentText(0.034)).toBe('3.4%');
  expect(percentText(0)).toBe('0%');
});

test('splitUnit scales big power and energy; countDecimals keeps whole numbers whole', () => {
  expect(splitUnit(1480, 'W')).toEqual({ value: 1.48, unit: 'kW' });
  expect(splitUnit(999, 'W')).toEqual({ value: 999, unit: 'W' });
  expect(splitUnit(2_500_000, 'Wh')).toEqual({ value: 2.5, unit: 'MWh' });
  expect(splitUnit(5, '%')).toEqual({ value: 5, unit: '%' });
  expect(countDecimals(7)).toBe(0);
  expect(countDecimals(1.48)).toBe(2);
  expect(countDecimals(15.5)).toBe(1);
  expect(countDecimals(150.5)).toBe(0);
  expect(countDecimals(1.48, 3)).toBe(3);
});

test('emptyMessage says why there is nothing', () => {
  const rows = (v: number | null, e?: string) => [
    { key: 'k', name: 'n', value: v, unit: '', entity: e },
  ];
  expect(emptyMessage([], states, true)).toContain('Choose');
  expect(emptyMessage(rows(1), states, false)).toContain('Choose');
  expect(emptyMessage(rows(1), states, true)).toBeNull();
  expect(emptyMessage(rows(null, 'sensor.zzz'), states, true)).toContain('Waiting for sensor.zzz');
  expect(emptyMessage(rows(null, 'sensor.c'), states, true)).toContain('no number');
});

test('rowTapAction finds the action written on a row', () => {
  const cfg = {
    entities: [
      { entity: 'sensor.a', tap_action: { action: 'navigate', navigation_path: '/x' } },
      'sensor.b',
    ],
  };
  expect(rowTapAction(cfg, 'sensor.a')?.action).toBe('navigate');
  expect(rowTapAction(cfg, 'sensor.b')).toBeUndefined();
  expect(rowTapAction(cfg, undefined)).toBeUndefined();
});
