import assert from 'node:assert/strict';
import { test } from 'vitest';
import { etagMatches, keepFor, shapeStates } from '@/features/devices/domain/ha-states.utils';

const raw = [
  {
    entity_id: 'light.kitchen',
    state: 'on',
    last_changed: '2026-11-22T10:00:00Z',
    attributes: {
      friendly_name: 'Kitchen',
      brightness: 200,
      effect_list: ['a', 'b'],
      icon: 'mdi:x',
      min_color_temp_kelvin: null,
    },
  },
  {
    entity_id: 'media_player.tv',
    state: 'playing',
    attributes: { friendly_name: 'TV', media_title: 'Show', app_name: 'Netflix', secret_blob: 1 },
  },
  {
    entity_id: 'sensor.power',
    state: '5',
    attributes: { app_name: 'not forwarded for a sensor', unit_of_measurement: 'W' },
  },
  {
    entity_id: 'select.washer_cycle_program',
    state: 'eco',
    attributes: { options: ['eco', 'quick'], friendly_name: 'Program' },
  },
  { entity_id: 'select.other', state: 'a', attributes: { options: ['a'] } },
  {
    entity_id: 'update.core',
    state: 'on',
    attributes: { latest_version: '2', installed_version: '1', junk: true },
  },
  { entity_id: 'vacuum.robot', state: 'docked', attributes: { battery_level: 80, x: 1, y: 2 } },
];

test('only the attributes the dashboard renders are forwarded, per kind of entity', () => {
  const out = Object.fromEntries(shapeStates(raw).map((s) => [s.entity_id, s]));
  assert.deepEqual(
    out['light.kitchen'].attributes,
    { friendly_name: 'Kitchen', brightness: 200, icon: 'mdi:x' },
    'null and unknown attributes are dropped, validated MDI icons are kept',
  );
  assert.equal(out['light.kitchen'].last_changed, '2026-11-22T10:00:00Z');
  assert.deepEqual(out['media_player.tv'].attributes, {
    friendly_name: 'TV',
    media_title: 'Show',
    app_name: 'Netflix',
  });
  assert.deepEqual(out['sensor.power'].attributes, { unit_of_measurement: 'W' });
  assert.deepEqual(out['select.washer_cycle_program'].attributes, {
    friendly_name: 'Program',
    options: ['eco', 'quick'],
  });
  assert.deepEqual(out['select.other'].attributes, {});
  assert.deepEqual(out['update.core'].attributes, { installed_version: '1', latest_version: '2' });
  assert.deepEqual(out['vacuum.robot'].attributes, { battery_level: 80, x: 1, y: 2 });
});

test('MDI attributes survive state forwarding; custom prefixes and injection strings do not', () => {
  const icons = [
    'mdi:lightbulb-group',
    'mdi:door-open',
    'hass:lightbulb',
    'mdi:../path',
    'mdi:<script>',
    `mdi:${'x'.repeat(61)}`,
  ];
  assert.deepEqual(
    shapeStates(
      icons.map((icon, i) => ({ entity_id: `light.icon_${i}`, state: 'on', attributes: { icon } })),
    ).map((st) => st.attributes.icon),
    ['mdi:lightbulb-group', 'mdi:door-open', undefined, undefined, undefined, undefined],
  );
});

test('the lists per kind are shared, not rebuilt per entity', () => {
  assert.equal(keepFor('sensor.a'), keepFor('light.b'));
  assert.equal(keepFor('media_player.a'), keepFor('remote.b'));
  assert.ok(
    keepFor('media_player.a').includes('entity_picture') &&
      !keepFor('sensor.a').includes('entity_picture'),
  );
});

test('something that is not a list is refused', () => {
  assert.throws(() => shapeStates({ message: '401: Unauthorized' }), /unexpected/);
});

test('If-None-Match: one tag, a list of tags, weak tags and * all match; others do not', () => {
  const tag = '"abc"';
  assert.ok(etagMatches(tag, tag));
  assert.ok(etagMatches(`"x", ${tag}`, tag));
  assert.ok(etagMatches(`W/${tag}`, tag));
  assert.ok(etagMatches('*', tag));
  assert.ok(!etagMatches('"other"', tag));
  assert.ok(!etagMatches(null, tag));
});
