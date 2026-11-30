import { expect, test } from 'vitest';
import {
  agoText,
  batteryColor,
  batteryOf,
  distanceText,
  haversineKm,
  homeOf,
  initialsOf,
  isDriving,
  latLonOf,
  lengthUnitOf,
  personRows,
  readPerson,
  ringKind,
  sortPeople,
  summaryText,
} from '@/features/lovelace/domain/lovelace-media-people.utils';

const ent = (
  entity_id: string,
  state: string,
  attributes: Record<string, unknown> = {},
  last_changed?: string,
) => ({ entity_id, state, attributes, last_changed });
const HOME = { lat: 44.4268, lon: 26.1025 };
const NOW = Date.parse('2026-03-01T12:00:00Z');

test('haversine matches known distances', () => {
  expect(haversineKm(HOME, HOME)).toBe(0);
  expect(haversineKm(HOME, { lat: 46.7712, lon: 23.6236 })).toBeGreaterThan(320);
  expect(haversineKm(HOME, { lat: 46.7712, lon: 23.6236 })).toBeLessThan(328);
  expect(haversineKm({ lat: 0, lon: 0 }, { lat: 0, lon: 1 })).toBeCloseTo(111.2, 0);
  expect(haversineKm({ lat: 90, lon: 0 }, { lat: -90, lon: 0 })).toBeCloseTo(20015, -1);
});

test('haversine is symmetric and survives the date line', () => {
  const a = { lat: 10, lon: 179.5 };
  const b = { lat: 10, lon: -179.5 };
  expect(haversineKm(a, b)).toBeCloseTo(haversineKm(b, a), 9);
  expect(haversineKm(a, b)).toBeLessThan(120);
});

test('a position needs latitude and longitude in range', () => {
  expect(latLonOf(ent('device_tracker.a', 'home', { latitude: 44.4, longitude: 26.1 }))).toEqual({
    lat: 44.4,
    lon: 26.1,
  });
  expect(
    latLonOf(ent('device_tracker.a', 'home', { latitude: '44.4', longitude: '26.1' })),
  ).toEqual({ lat: 44.4, lon: 26.1 });
  expect(latLonOf(ent('device_tracker.a', 'home', { latitude: 144, longitude: 26 }))).toBeNull();
  expect(latLonOf(ent('device_tracker.a', 'home', { latitude: 44 }))).toBeNull();
  expect(latLonOf(undefined)).toBeNull();
});

test('the length unit follows Home Assistant', () => {
  expect(lengthUnitOf('mi')).toBe('mi');
  expect(lengthUnitOf('ft')).toBe('mi');
  expect(lengthUnitOf('km')).toBe('km');
  expect(lengthUnitOf(undefined)).toBe('km');
});

test('distances read in metres, km, feet and miles', () => {
  expect(distanceText(0.85, 'km')).toBe('850 m');
  expect(distanceText(0.043, 'km')).toBe('40 m');
  expect(distanceText(3.44, 'km')).toBe('3.4 km');
  expect(distanceText(12.3, 'km')).toBe('12 km');
  expect(distanceText(0.1, 'mi')).toBe('330 ft');
  expect(distanceText(0.64, 'mi')).toBe('0.4 mi');
  expect(distanceText(20, 'mi')).toBe('12 mi');
  expect(distanceText(-1, 'km')).toBe('');
  expect(distanceText(NaN, 'mi')).toBe('');
  expect(distanceText(0, 'km')).toBe('0 m');
});

test('the ring says home, away, zone, driving or unknown', () => {
  expect(ringKind('home', false)).toBe('home');
  expect(ringKind('not_home', false)).toBe('away');
  expect(ringKind('Work', false)).toBe('zone');
  expect(ringKind('not_home', true)).toBe('driving');
  expect(ringKind('home', true)).toBe('home');
  expect(ringKind('unknown', false)).toBe('unknown');
  expect(ringKind('unavailable', true)).toBe('unknown');
  expect(ringKind('', false)).toBe('unknown');
});

test('driving comes from the activity or from a speed above walking while away', () => {
  expect(isDriving({ activity: 'Automotive' }, false)).toBe(true);
  expect(isDriving({ activity: 'walking' }, true)).toBe(false);
  expect(isDriving({ speed: 14 }, true)).toBe(true);
  expect(isDriving({ speed: 14 }, false)).toBe(false);
  expect(isDriving({ speed: 1.2 }, true)).toBe(false);
  expect(isDriving({ speed: -1 }, true)).toBe(false);
  expect(isDriving({}, true)).toBe(false);
});

test('initials take up to two capitals', () => {
  expect(initialsOf('Sara Ionescu')).toBe('SI');
  expect(initialsOf('elena')).toBe('E');
  expect(initialsOf('Ana-Maria de Vries')).toBe('AM');
  expect(initialsOf('  ')).toBe('?');
  expect(initialsOf('')).toBe('?');
  expect(initialsOf('Ștefan Țurcanu')).toBe('ȘȚ');
});

test('how long ago reads as minutes, hours, days', () => {
  expect(agoText(10_000)).toBe('just now');
  expect(agoText(5 * 60_000)).toBe('5 min');
  expect(agoText(3 * 3_600_000)).toBe('3 h');
  expect(agoText(47 * 3_600_000)).toBe('47 h');
  expect(agoText(72 * 3_600_000)).toBe('3 d');
  expect(agoText(NaN)).toBe('just now');
});

test('battery readings are percent, charging flagged, colours by level', () => {
  expect(batteryOf(78.4, true)).toEqual({ pct: 78, charging: true });
  expect(batteryOf('55', 'on')).toEqual({ pct: 55, charging: true });
  expect(batteryOf(140, false)).toEqual({ pct: 100, charging: false });
  expect(batteryOf(undefined, false)).toBeNull();
  expect(batteryOf('unknown', false)).toBeNull();
  expect(batteryColor(10)).toBe('#ff5d5d');
  expect(batteryColor(30)).toBe('#ffb020');
  expect(batteryColor(80)).toBe('#3ddc84');
});

test('rows come from entities and per person options, merged by entity', () => {
  expect(
    personRows(
      ['person.a', { entity: 'person.b', name: 'B' }],
      [{ entity: 'person.a', name: 'Anna' }, { entity: 'person.c' }],
    ),
  ).toEqual([
    { entity: 'person.a', name: 'Anna' },
    { entity: 'person.b', name: 'B' },
    { entity: 'person.c' },
  ]);
  expect(personRows(undefined, undefined)).toEqual([]);
  expect(personRows(['person.a', 'person.a', 7, null], 'nope')).toEqual([{ entity: 'person.a' }]);
});

test('home is the home zone, else the Home Assistant configuration', () => {
  const states = { 'zone.home': ent('zone.home', 'zoning', { latitude: 44.4, longitude: 26.1 }) };
  expect(homeOf(states)).toEqual({ lat: 44.4, lon: 26.1 });
  expect(homeOf({}, 'zone.home', { latitude: 1, longitude: 2 })).toEqual({ lat: 1, lon: 2 });
  expect(homeOf({}, 'zone.home', { latitude: 1 })).toBeNull();
  expect(homeOf({}, 'zone.home', null)).toBeNull();
  expect(homeOf({})).toBeNull();
});

test('a person is read from the entity and the tracker behind it', () => {
  const states = {
    'person.anna': ent(
      'person.anna',
      'not_home',
      { friendly_name: 'Anna', source: 'device_tracker.phone', entity_picture: '/local/a.jpg' },
      '2026-03-01T09:00:00Z',
    ),
    'device_tracker.phone': ent('device_tracker.phone', 'not_home', {
      latitude: 44.5182,
      longitude: 26.2111,
      battery_level: 17,
      speed: 0,
    }),
  };
  const p = readPerson(states, { entity: 'person.anna' }, HOME, NOW);
  expect(p).toMatchObject({
    id: 'person.anna',
    name: 'Anna',
    state: 'not_home',
    kind: 'away',
    zone: 'Away',
    picture: '/local/a.jpg',
    battery: { pct: 17, charging: false },
  });
  expect(p.km).toBeGreaterThan(12);
  expect(p.km).toBeLessThan(14);
  expect(p.since).toBe(3 * 3_600_000);
});

test('at home there is no distance and the zone is the home name', () => {
  const states = {
    'zone.home': ent('zone.home', 'zoning', {
      friendly_name: 'Casa',
      latitude: 44.4268,
      longitude: 26.1025,
    }),
    'person.anna': ent('person.anna', 'home', { latitude: 44.4268, longitude: 26.1025 }),
  };
  const p = readPerson(states, { entity: 'person.anna' }, homeOf(states), NOW);
  expect(p).toMatchObject({ kind: 'home', zone: 'Casa', km: null });
});

test('options override the name, picture, tracker and battery', () => {
  const states = {
    'person.anna': ent('person.anna', 'Work', { friendly_name: 'Anna' }),
    'device_tracker.other': ent('device_tracker.other', 'not_home', {
      latitude: 44.43,
      longitude: 26.11,
      battery_level: 90,
    }),
    'sensor.bat': ent('sensor.bat', '64'),
  };
  const p = readPerson(
    states,
    {
      entity: 'person.anna',
      name: 'Ana',
      picture: '/p.png',
      tracker_entity: 'device_tracker.other',
      battery_entity: 'sensor.bat',
    },
    HOME,
    NOW,
  );
  expect(p).toMatchObject({
    name: 'Ana',
    picture: '/p.png',
    kind: 'zone',
    zone: 'Work',
    battery: { pct: 64 },
  });
  expect(p.km).not.toBeNull();
});

test('a driving tracker makes an away person driving', () => {
  const states = {
    'person.kid': ent('person.kid', 'not_home', { source: 'device_tracker.k' }),
    'device_tracker.k': ent('device_tracker.k', 'not_home', { speed: 14, activity: 'automotive' }),
  };
  expect(readPerson(states, { entity: 'person.kid' }, HOME, NOW).kind).toBe('driving');
});

test('missing and unknown people do not throw', () => {
  const gone = readPerson({}, { entity: 'person.ghost' }, null, NOW);
  expect(gone).toMatchObject({
    name: 'ghost',
    kind: 'unknown',
    zone: 'Unknown',
    picture: null,
    battery: null,
    km: null,
    since: null,
  });
  const odd = readPerson(
    { 'person.x': ent('person.x', 'unknown', {}, 'not a date') },
    { entity: 'person.x' },
    HOME,
    NOW,
  );
  expect(odd.since).toBeNull();
});

test('people sort as listed, home first or by name, and are summarised', () => {
  const states = {
    'person.b': ent('person.b', 'not_home', { friendly_name: 'Bea' }),
    'person.a': ent('person.a', 'home', { friendly_name: 'Ann' }),
    'person.c': ent('person.c', 'Work', { friendly_name: 'Cy' }),
    'person.d': ent('person.d', 'unknown', { friendly_name: 'Di' }),
  };
  const list = ['person.b', 'person.a', 'person.c', 'person.d'].map((id) =>
    readPerson(states, { entity: id }, HOME, NOW),
  );
  expect(sortPeople(list, 'config').map((p) => p.id)).toEqual([
    'person.b',
    'person.a',
    'person.c',
    'person.d',
  ]);
  expect(sortPeople(list, 'home_first')[0].id).toBe('person.a');
  expect(sortPeople(list, 'name').map((p) => p.name)).toEqual(['Ann', 'Bea', 'Cy', 'Di']);
  expect(list.map((p) => p.id)).toEqual(['person.b', 'person.a', 'person.c', 'person.d']);
  expect(summaryText(list)).toBe('1 home, 1 away, 1 in a zone, 1 unknown');
  expect(summaryText([])).toBe('');
});
