import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { changedText, mapPeople, whereWord } from '@/features/map/domain/map-people.utils';

const st = (
  entity_id: string,
  state: string,
  attributes: HAState['attributes'] = {},
  last_changed?: string,
): HAState => ({ entity_id, state, attributes, last_changed });

test('a person with a position is drawn, one without is only listed, and only persons count', () => {
  const out = mapPeople({
    'person.anna': st('person.anna', 'home', {
      friendly_name: 'Anna',
      latitude: 48.1,
      longitude: 11.5,
      gps_accuracy: 25,
      source: 'device_tracker.phone',
    }),
    'person.bob': st('person.bob', 'unknown', { friendly_name: 'Bob' }),
    'device_tracker.phone': st('device_tracker.phone', 'home', { latitude: 1, longitude: 1 }),
    'zone.home': st('zone.home', '0', { latitude: 48, longitude: 11 }),
  });
  assert.deepEqual(
    out.map((p) => [p.name, p.at !== null]),
    [
      ['Anna', true],
      ['Bob', false],
    ],
  );
  assert.equal(out[0].accuracy, 25);
  assert.equal(out[0].source, 'device_tracker.phone');
});

test('a position that is not on Earth, and an accuracy that is not a distance, are ignored', () => {
  const [p] = mapPeople({
    'person.x': st('person.x', 'home', { latitude: 91, longitude: 0, gps_accuracy: 10 }),
  });
  assert.equal(p.at, null);
  assert.equal(p.accuracy, null);
  assert.equal(
    mapPeople({
      'person.y': st('person.y', 'home', { latitude: 1, longitude: 2, gps_accuracy: 0 }),
    })[0].accuracy,
    null,
  );
});

test('a person without a name is named after their id', () => {
  assert.equal(
    mapPeople({ 'person.jan_de_vries': st('person.jan_de_vries', 'home') })[0].name,
    'jan de vries',
  );
});

test('states in plain words, and when they changed', () => {
  assert.deepEqual(['home', 'not_home', 'Work', 'unknown'].map(whereWord), [
    'Home',
    'Away',
    'Work',
    'Unknown',
  ]);
  const now = Date.parse('2026-01-01T12:00:00Z');
  const [p] = mapPeople({ 'person.a': st('person.a', 'home', {}, '2026-01-01T11:48:00Z') });
  assert.equal(changedText(p, now), 'Changed 12 min ago');
  assert.equal(changedText({ changedMs: null }, now), '');
});
