import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { MobileCard } from '@/features/mobile/domain/mobile-dashboard.model';
import {
  agoWords,
  dashboardEntities,
  filterRows,
  groupByRoom,
  NO_ROOM,
  roomIndex,
  sortRows,
  tableRows,
} from '@/features/mobile/domain/mobile-table.utils';
import type { Home } from '@/features/mobile/domain/mobile-view.utils';

const st = (
  entity_id: string,
  state: string,
  attributes: HAState['attributes'] = {},
  last_changed?: string,
): HAState => ({ entity_id, state, attributes, last_changed });
const list = [
  st(
    'sensor.hall_temp',
    '19.5',
    { friendly_name: 'Hall temp', unit_of_measurement: '°C' },
    '2026-01-01T10:00:00Z',
  ),
  st(
    'sensor.kitchen_temp',
    '9.5',
    { friendly_name: 'Kitchen temp', unit_of_measurement: '°C' },
    '2026-01-01T12:00:00Z',
  ),
  st('light.kitchen', 'on', { friendly_name: 'Kitchen light' }, '2026-01-01T11:00:00Z'),
  st('light.shed', 'unavailable', { friendly_name: 'Shed' }),
];
const home: Home = {
  states: Object.fromEntries(list.map((s) => [s.entity_id, s])),
  plan: null,
  areas: [
    { id: 'kitchen', name: 'Kitchen' },
    { id: 'hall', name: 'Hall' },
  ],
  entityArea: {
    'sensor.hall_temp': 'hall',
    'sensor.kitchen_temp': 'kitchen',
    'light.kitchen': 'kitchen',
  },
};
const rows = () =>
  tableRows(
    list.map((s) => s.entity_id),
    home,
    roomIndex(home),
  );

test('each device lands in its room; one without a room says so', () => {
  const r = rows();
  assert.deepEqual(
    r.map((x) => x.room),
    ['Hall', 'Kitchen', 'Kitchen', NO_ROOM],
  );
});

test('numbers sort as numbers (9.5 before 19.5), names as words', () => {
  const sensors = rows().filter((r) => r.number !== null);
  assert.deepEqual(
    sortRows(sensors, 'state').map((r) => r.name),
    ['Kitchen temp', 'Hall temp'],
  );
  assert.deepEqual(
    sortRows(sensors, 'state', true).map((r) => r.name),
    ['Hall temp', 'Kitchen temp'],
  );
});

test("room sort keeps 'Other' last, and last-changed shows the newest first", () => {
  assert.deepEqual(
    sortRows(rows(), 'room').map((r) => r.room),
    ['Hall', 'Kitchen', 'Kitchen', NO_ROOM],
  );
  assert.equal(sortRows(rows(), 'changed')[0].name, 'Kitchen temp');
});

test('a search needs every word, across name, room and state', () => {
  assert.deepEqual(
    filterRows(rows(), 'kitchen on').map((r) => r.name),
    ['Kitchen light'],
  );
  assert.deepEqual(filterRows(rows(), '  ').length, 4);
  assert.equal(filterRows(rows(), 'nothing like it').length, 0);
});

test('values-only drops the unit of a plain reading', () => {
  assert.equal(tableRows(['sensor.hall_temp'], home, new Map(), true)[0].state, '19.5');
  assert.equal(tableRows(['sensor.hall_temp'], home, new Map())[0].state, '19.5°C');
});

test('groups keep the order rooms first appear', () => {
  assert.deepEqual(
    groupByRoom(sortRows(rows(), 'room')).map((g) => [g.room, g.rows.length]),
    [
      ['Hall', 1],
      ['Kitchen', 2],
      [NO_ROOM, 1],
    ],
  );
});

test("'how long ago' is said in plain words", () => {
  const now = Date.parse('2026-01-02T00:00:00Z');
  assert.equal(agoWords(now - 10_000, now), 'just now');
  assert.equal(agoWords(now - 5 * 60_000, now), '5 min ago');
  assert.equal(agoWords(now - 3 * 3600_000, now), '3 h ago');
  assert.equal(agoWords(0, now), 'unknown');
});

test('the dashboard table lists each device once, and a Table card with nothing picked does not flood it', () => {
  const c = (kind: MobileCard['kind'], extra: Partial<MobileCard> = {}): MobileCard => ({
    id: kind + (extra.entities?.join('') ?? ''),
    kind,
    size: 2,
    ...extra,
  });
  const ids = dashboardEntities(
    [
      c('lights'),
      c('entities', { entities: ['light.kitchen', 'sensor.hall_temp'] }),
      c('table'),
      c('note'),
    ],
    home,
  );
  assert.deepEqual(ids, ['light.kitchen', 'light.shed', 'sensor.hall_temp']);
});
