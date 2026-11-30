import { expect, test } from 'vitest';
import {
  compareNames,
  parseRow,
  parseRows,
  stableSort,
} from '@/features/lovelace/domain/lovelace-home-rows.utils';

test('a string and an object row both parse', () => {
  expect(parseRow('light.a')).toEqual({ entity: 'light.a' });
  expect(
    parseRow({
      entity: 'light.b',
      name: ' Lamp ',
      icon: 'mdi:lamp',
      color: '#f00',
      tap_action: { action: 'none' },
    }),
  ).toEqual({
    entity: 'light.b',
    name: 'Lamp',
    icon: 'mdi:lamp',
    color: '#f00',
    tap_action: { action: 'none' },
  });
});

test('bad rows are skipped, not thrown', () => {
  expect(parseRow(null)).toBeNull();
  expect(parseRow(42)).toBeNull();
  expect(parseRow({ entity: 'nope' })).toBeNull();
  expect(parseRow({ name: 'x' })).toBeNull();
  expect(parseRow({ entity: 'light.a', name: '', tap_action: 'toggle' })).toEqual({
    entity: 'light.a',
  });
});

test('rows of several lists keep order and the first row for an entity wins', () => {
  const rows = parseRows(
    ['light.a', 'light.b'],
    [
      { entity: 'light.b', name: 'dup' },
      { entity: 'light.c', name: 'C' },
    ],
    'not a list',
    undefined,
  );
  expect(rows.map((r) => r.entity)).toEqual(['light.a', 'light.b', 'light.c']);
  expect(rows[1].name).toBeUndefined();
});

test('stableSort keeps equal items in order', () => {
  const out = stableSort(
    [
      { k: 1, n: 'a' },
      { k: 0, n: 'b' },
      { k: 1, n: 'c' },
      { k: 0, n: 'd' },
    ],
    (a, b) => a.k - b.k,
  );
  expect(out.map((x) => x.n)).toEqual(['b', 'd', 'a', 'c']);
  expect(stableSort([], () => 0)).toEqual([]);
});

test('names sort naturally and ignore case', () => {
  expect(['Lamp 10', 'lamp 2', 'Kitchen'].sort(compareNames)).toEqual([
    'Kitchen',
    'lamp 2',
    'Lamp 10',
  ]);
});
