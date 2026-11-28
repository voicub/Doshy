import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  clampRadius,
  radiusToSlider,
  sliderToRadius,
  draftAt,
  fieldsOf,
  readOnlyReason,
  zoneChanges,
} from '@/features/map/domain/map-zone-edit.utils';
import type { ZoneRow } from '@/features/map/domain/map-zones.utils';

const row: ZoneRow = {
  entityId: 'zone.work',
  zoneId: 'work',
  name: 'Work',
  latitude: 48.1,
  longitude: 11.5,
  radius: 100,
  passive: false,
  icon: 'mdi:briefcase',
  editable: true,
};

test('an update carries only what changed', () => {
  const f = fieldsOf(row);
  assert.deepEqual(zoneChanges(f, f), {});
  assert.deepEqual(zoneChanges(f, { ...f, latitude: 48.2, longitude: 11.6, radius: 250 }), {
    latitude: 48.2,
    longitude: 11.6,
    radius: 250,
  });
  assert.deepEqual(zoneChanges(f, { ...f, name: '  Office ' }), { name: 'Office' });
  assert.deepEqual(zoneChanges(f, { ...f, passive: true }), { passive: true });
});

test('an icon can be changed but not emptied, because Home Assistant refuses an empty one', () => {
  const f = fieldsOf(row);
  assert.deepEqual(zoneChanges(f, { ...f, icon: '' }), {});
  assert.deepEqual(zoneChanges(f, { ...f, icon: 'mdi:domain' }), { icon: 'mdi:domain' });
});

test('a new zone starts 100 m wide where the map was tapped, rounded to centimetres', () => {
  assert.deepEqual(draftAt(48.12345678, 11.98765432), {
    name: '',
    latitude: 48.123457,
    longitude: 11.987654,
    radius: 100,
    passive: false,
    icon: '',
  });
});

test("a dragged radius stays a whole number of metres inside Home Assistant's limits", () => {
  assert.deepEqual([0.2, 99.6, 5e6].map(clampRadius), [1, 100, 100000]);
});

test('each zone that cannot be edited says where to change it', () => {
  assert.match(
    readOnlyReason({ ...row, entityId: 'zone.home', zoneId: null, editable: false }, null),
    /Settings, System, General/,
  );
  assert.match(
    readOnlyReason({ ...row, zoneId: null, editable: false }, null),
    /configuration file/,
  );
  assert.equal(
    readOnlyReason({ ...row, zoneId: null, editable: false }, 'Not an admin.'),
    'Not an admin.',
  );
  assert.equal(readOnlyReason(row, 'Not an admin.'), '');
});

test('the radius slider covers 1 m to 100 km and a value comes back close to where it was put', () => {
  assert.deepEqual([0, 100].map(sliderToRadius), [1, 100000]);
  for (const m of [5, 100, 750, 20000])
    assert.ok(Math.abs(sliderToRadius(radiusToSlider(m)) / m - 1) < 0.13, String(m));
});
