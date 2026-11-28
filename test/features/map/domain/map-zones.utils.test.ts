import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  buildPersonRows,
  buildTrackers,
  buildZoneRows,
  parseDelete,
  parsePersonInput,
  parseZoneInput,
  personUpdateCommand,
  zoneCreateCommand,
  zoneUpdateCommand,
} from '@/features/map/domain/map-zones.utils';

const ok = { name: '  Gym ', latitude: 45.5, longitude: 25.1, radius: 100 };

test('zone create: trims, defaults, and refuses every out-of-range field', () => {
  const v = parseZoneInput(ok, 'create');
  assert.ok(v.ok && v.value.name === 'Gym' && v.value.passive === false && v.value.icon === '');
  const refuse = (patch: object) =>
    assert.equal(parseZoneInput({ ...ok, ...patch }, 'create').ok, false, JSON.stringify(patch));
  refuse({ name: '   ' });
  refuse({ name: 'x'.repeat(65) });
  refuse({ name: 5 });
  refuse({ latitude: 91 });
  refuse({ latitude: '1' });
  refuse({ longitude: -181 });
  refuse({ longitude: NaN });
  refuse({ radius: 0 });
  refuse({ radius: 100001 });
  refuse({ radius: null });
  refuse({ icon: 'home' });
  refuse({ icon: 'mdi:Home' });
  refuse({ passive: 'yes' });
  assert.equal(parseZoneInput({ ...ok, radius: undefined }, 'create').ok, false);
  assert.ok(parseZoneInput({ ...ok, icon: 'mdi:home-outline', radius: 100000 }, 'create').ok);
  assert.equal(parseZoneInput(null, 'create').ok, false);
});

test('zone update: needs a valid id and at least one valid field, only given fields go on', () => {
  assert.equal(parseZoneInput({ radius: 5 }, 'update').ok, false);
  assert.equal(parseZoneInput({ zoneId: 'Bad Id', radius: 5 }, 'update').ok, false);
  assert.equal(parseZoneInput({ zoneId: 'gym' }, 'update').ok, false);
  const v = parseZoneInput({ zoneId: 'gym', radius: 250, evil: 1, user_id: 'x' }, 'update');
  assert.ok(v.ok);
  assert.deepEqual(zoneUpdateCommand(v.value), {
    type: 'zone/update',
    zone_id: 'gym',
    radius: 250,
  });
  assert.deepEqual(zoneCreateCommand({ ...ok, name: 'Gym', passive: true, icon: '' }), {
    type: 'zone/create',
    name: 'Gym',
    latitude: 45.5,
    longitude: 25.1,
    radius: 100,
    passive: true,
  });
});

test('person input: trackers must be well formed and known; commands never carry user_id or picture', () => {
  const known = new Set(['device_tracker.phone']);
  assert.equal(
    parsePersonInput({ name: 'Ann', deviceTrackers: ['device_tracker.ghost'] }, 'create', known).ok,
    false,
  );
  assert.equal(
    parsePersonInput({ name: 'Ann', deviceTrackers: ['sensor.phone'] }, 'create').ok,
    false,
  );
  assert.equal(parsePersonInput({ name: '', deviceTrackers: [] }, 'create').ok, false);
  const v = parsePersonInput(
    {
      personId: 'ann',
      deviceTrackers: ['device_tracker.phone', 'device_tracker.phone'],
      user_id: 'u',
      picture: 'p',
    },
    'update',
    known,
  );
  assert.ok(v.ok);
  assert.deepEqual(personUpdateCommand(v.value), {
    type: 'person/update',
    person_id: 'ann',
    device_trackers: ['device_tracker.phone'],
  });
  assert.equal(parsePersonInput({ personId: 'ann' }, 'update').ok, false);
});

test('delete needs the id and confirm: true exactly', () => {
  assert.equal(parseDelete({ zoneId: 'gym' }, 'zone').ok, false);
  assert.equal(parseDelete({ zoneId: 'gym', confirm: 'true' }, 'zone').ok, false);
  assert.deepEqual(parseDelete({ zoneId: 'gym', confirm: true }, 'zone'), {
    ok: true,
    value: 'gym',
  });
  assert.equal(parseDelete({ zoneId: 'gym', confirm: true }, 'person').ok, false);
});

const st = (entity_id: string, attributes: object, state = 'x') => ({
  entity_id,
  state,
  attributes,
});

test('zone rows: storage zones are editable, zone.home and yaml zones are not, a fresh zone without an entity still shows', () => {
  const states = [
    st('zone.home', { friendly_name: 'Home', latitude: 1, longitude: 2, radius: 100 }),
    st('zone.gym', { friendly_name: 'Gym', latitude: 3, longitude: 4, radius: 50, id: 'gym' }),
    st('zone.yaml', { friendly_name: 'Yaml', latitude: 5, longitude: 6, radius: 70 }),
    st('zone.broken', { friendly_name: 'No coords' }),
  ];
  const storage = [
    { id: 'gym', name: 'Gym', latitude: 3, longitude: 4, radius: 50, passive: false },
    {
      id: 'new',
      name: 'New',
      latitude: 7,
      longitude: 8,
      radius: 9,
      passive: true,
      icon: 'mdi:flag',
    },
  ];
  const rows = buildZoneRows(states, storage);
  assert.deepEqual(
    rows.map((r) => [r.entityId, r.editable]),
    [
      ['zone.home', false],
      ['zone.gym', true],
      ['zone.yaml', false],
      ['zone.new', true],
    ],
  );
  assert.ok(buildZoneRows(states, null).every((r) => !r.editable && r.zoneId === null));
});

test('person rows and trackers', () => {
  const states = [
    st('person.ann', { friendly_name: 'Ann', id: 'ann', device_trackers: ['device_tracker.a'] }),
    st('person.yaml', { friendly_name: 'Y', device_trackers: ['device_tracker.y'] }),
    st('device_tracker.b', { friendly_name: 'B phone' }),
    st('device_tracker.a', {}),
  ];
  const rows = buildPersonRows(states, [
    { id: 'ann', name: 'Ann', device_trackers: ['device_tracker.b'], user_id: 'u' },
  ]);
  assert.deepEqual(
    rows.map((r) => [r.entityId, r.editable, r.deviceTrackers]),
    [
      ['person.ann', true, ['device_tracker.b']],
      ['person.yaml', false, ['device_tracker.y']],
    ],
  );
  assert.deepEqual(
    buildTrackers(states).map((t) => t.entityId),
    ['device_tracker.b', 'device_tracker.a'],
  );
});
