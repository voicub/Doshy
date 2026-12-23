// The dashboard generator: the YAML writer and reader agree, the home is grouped by what exists, and no dashboard names an entity that is not in the input.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildDashboard } from './dashboard/build.mjs';
import { inferEntity } from './dashboard/infer.mjs';
import { buildHome, entriesFromIds, entriesFromStates } from './dashboard/model.mjs';
import { emit } from './dashboard/yaml-emit.mjs';
import { parse } from './dashboard/yaml-parse.mjs';
import { parseArgs, render } from './make-dashboard.mjs';

const fixture = JSON.parse(readFileSync('test/fixtures/dashboard-synthetic-home.json', 'utf8'));
const entries = entriesFromIds(fixture.entries).map((e, i) => ({
  ...e,
  category: fixture.entries[i].category ?? null,
}));
const OPTS = {
  areas: fixture.areas,
  entityArea: fixture.entityArea,
  roles: { 'switch.bathroom_switch_left': 'fan' },
  names: { 'switch.bathroom_fan': 'Bathroom fan' },
};
const home = () => buildHome(entries, { ...OPTS, roles: { 'switch.main_power': 'protected' } });

/** The data of a dashboard: comment keys ("# ...") are text for the YAML file, not settings. */
const data = (node) =>
  JSON.parse(JSON.stringify(node, (k, v) => (k.startsWith('# ') ? undefined : v)));

const ID = /^(?:[a-z_]+)\.[a-z0-9_]+$/;
const DOMAINS = new Set(entries.map((e) => e.domain).concat(['zone']));
const SKIP_KEYS = new Set(['perform_action', 'service', 'media_query']);
/** Every entity id a dashboard names (strings shaped like an id with a domain the home has), with where it was found. */
function idsIn(node, key = '', out = new Set()) {
  if (typeof node === 'string') {
    if (!SKIP_KEYS.has(key) && ID.test(node) && DOMAINS.has(node.split('.')[0])) out.add(node);
  } else if (Array.isArray(node)) node.forEach((n) => idsIn(n, key, out));
  else if (node && typeof node === 'object')
    for (const [k, v] of Object.entries(node)) idsIn(v, k, out);
  return out;
}

test('the YAML writer and reader agree on every shape the dashboards use', () => {
  const value = {
    title: 'Home',
    views: [
      {
        icon: 'mdi:home',
        text: "it's: tricky # not a comment",
        number: 4.5,
        flag: false,
        empty: [],
        tight: { condition: 'screen', media_query: '(min-width: 600px)' },
        list: ['a b', 'light.x', 'true', '12', ''],
        long: [{ entity: 'light.a' }, { entity: 'light.b', name: 'B' }],
        '# note': 'a comment key is not data',
        sections: [
          {
            type: 'grid',
            cards: [
              { type: 'markdown', content: "Line one\nLine two with {{ states('a.b') }}\n" },
              { type: 'x', content: 'no trailing newline\nsecond' },
            ],
          },
        ],
      },
    ],
  };
  const text = emit(value, ['header one']);
  const { '# note': _comment, ...expected } = value.views[0];
  assert.deepEqual(parse(text), { title: 'Home', views: [expected] });
  assert.ok(text.startsWith('# header one\n'));
  assert.ok(text.includes('# note a comment key is not data'));
});

test('the reader refuses what it cannot read instead of guessing', () => {
  assert.throws(() => parse('a: &anchor 1\n'), /unsupported/);
  assert.throws(() => parse('just text\n'), /key: value/);
});

test('an id alone says its domain, a readable name and the usual class and unit', () => {
  assert.deepEqual(
    (({ domain, name, device_class, unit }) => ({ domain, name, device_class, unit }))(
      inferEntity('sensor.bathroom_climate_temperature'),
    ),
    {
      domain: 'sensor',
      name: 'Bathroom climate temperature',
      device_class: 'temperature',
      unit: '°C',
    },
  );
  assert.equal(inferEntity('binary_sensor.office_window_contact').device_class, 'window');
  assert.equal(inferEntity('sensor.house_power_energy').device_class, 'energy');
});

test('entries from states carry the registry category and never a value', () => {
  const [one] = entriesFromStates(
    [
      {
        entity_id: 'sensor.a_battery',
        state: '12',
        attributes: {
          device_class: 'battery',
          unit_of_measurement: '%',
          friendly_name: 'A battery',
        },
      },
    ],
    [{ id: 'sensor.a_battery', category: 'diagnostic' }],
  );
  assert.equal(one.category, 'diagnostic');
  assert.ok(!JSON.stringify(one).includes('12'));
});

test('the home is grouped by role and area', () => {
  const h = home();
  assert.deepEqual(
    h.lights.filter((id) => id.startsWith('switch.')),
    ['switch.bathroom_light', 'switch.hall_light'],
  );
  assert.deepEqual(h.fans, ['fan.bedroom_fan', 'switch.bathroom_fan']);
  assert.ok(h.plugs.includes('switch.coffee_plug') && !h.plugs.includes('switch.main_power'));
  assert.ok(
    !h.list('switch').includes('switch.speaker_do_not_disturb_switch') &&
      !h.list('switch').includes('switch.plug_child_lock'),
    'settings of devices are not switches to show',
  );
  assert.deepEqual(h.cameras, ['camera.front_medium_resolution_channel', 'camera.garden']);
  assert.ok(!h.players.includes('media_player.voice_assistant_media_player'));
  assert.deepEqual(h.doors, ['binary_sensor.front_door', 'binary_sensor.kitchen_window']);
  assert.deepEqual(h.batteries, ['sensor.door_battery', 'sensor.garden_battery']);
  assert.equal(h.energy.housePower, 'sensor.house_power');
  assert.equal(
    h.areas.map((a) => a.id).join(),
    'bathroom,bedroom,garden,kitchen,living_room',
    'sorted by name; garden holds the camera named after it',
  );
  assert.ok(
    !buildHome(entries, {
      ...OPTS,
      areas: [...fixture.areas, { id: 'attic', name: 'Attic' }],
    }).areas.some((a) => a.id === 'attic'),
    'an area with nothing in it is left out',
  );
  const bath = h.room(h.areas[0]);
  assert.deepEqual(
    [bath.fans, bath.lights, bath.leaks],
    [['switch.bathroom_fan'], ['switch.bathroom_light'], ['binary_sensor.bathroom_leak']],
  );
});

test('an entity without an area is placed by its name; hidden ids and assignments are honoured', () => {
  const extra = entriesFromIds(['light.bedroom_wardrobe', 'light.rack']).map((e) => ({
    ...e,
    category: null,
  }));
  const h = buildHome([...entries, ...extra], {
    ...OPTS,
    assign: { 'light.rack': 'garden' },
    hide: ['light.living_lamp'],
  });
  assert.ok(h.room({ id: 'bedroom' }).lights.includes('light.bedroom_wardrobe'));
  assert.deepEqual(h.room({ id: 'garden' }).lights, ['light.rack']);
  assert.ok(!h.lights.includes('light.living_lamp'));
});

test('no dashboard names an entity that is not in the input, and every one reads back from its YAML', () => {
  for (const energyDashboard of [false, true]) {
    const dashboard = buildDashboard(buildHome(entries, { ...OPTS, energyDashboard }), {
      title: 'Flat',
    });
    const known = new Set(entries.map((e) => e.id));
    const named = idsIn(dashboard);
    assert.ok(named.size > 20, `only ${named.size} entities used`);
    assert.deepEqual(
      [...named].filter((id) => !known.has(id)),
      [],
    );
    assert.deepEqual(parse(emit(dashboard)), data(dashboard));
    assert.equal(dashboard.views[0].path, 'home');
    assert.ok(dashboard.views.every((v) => v.type === 'sections' && v.title && v.path && v.icon));
    assert.equal(new Set(dashboard.views.map((v) => v.path)).size, dashboard.views.length);
  }
});

test('a home with nothing in it still makes a dashboard, and one light makes a small one', () => {
  const none = buildDashboard(buildHome([], {}), {});
  assert.ok(Array.isArray(none.views));
  assert.doesNotThrow(() => emit(none));
  const one = buildDashboard(buildHome(entriesFromIds(['light.lamp']), {}), {});
  assert.ok(idsIn(one).has('light.lamp'));
  assert.ok(one.views.length >= 1 && one.views.length <= none.views.length + 3);
});

test('the Look option reaches every Doshy card and nothing else', () => {
  const dashboard = buildDashboard(home(), { look: 'aurora' });
  const cards = JSON.stringify(dashboard).match(/"type":"custom:doshy-[a-z-]+"/g) ?? [];
  const looks = JSON.stringify(dashboard).match(/"look":\{"preset":"aurora"\}/g) ?? [];
  assert.equal(looks.length, cards.length);
  assert.ok(!JSON.stringify(buildDashboard(home(), {})).includes('"look"'));
});

test('render writes the header and the same dashboard the builder made', () => {
  const text = render(
    { entries, areas: fixture.areas, entityArea: fixture.entityArea, energyDashboard: false },
    { title: 'Flat' },
    {},
  );
  assert.ok(text.startsWith('# Doshy dashboard for Home Assistant'));
  assert.equal(parse(text).title, 'Flat');
  assert.ok(!/[\u2013\u2014]/.test(text), 'no em or en dashes');
  assert.ok(!/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/.test(text), 'no address in the file');
});

test('the command line takes flags and values and refuses the rest', () => {
  assert.deepEqual(parseArgs(['--url', 'http://localhost:3001', '--with-3d', '--out', 'x.yaml']), {
    url: 'http://localhost:3001',
    'with-3d': true,
    out: 'x.yaml',
  });
  assert.throws(() => parseArgs(['--url']), /needs a value/);
  assert.throws(() => parseArgs(['stray']), /unexpected/);
});

test('the committed home.json is the dashboard config of home.yaml, exactly what lovelace/config/save takes', () => {
  const fromYaml = parse(readFileSync('docs/lovelace-dashboard/home.yaml', 'utf8'));
  const fromJson = JSON.parse(readFileSync('docs/lovelace-dashboard/home.json', 'utf8'));
  assert.deepEqual(fromJson, fromYaml);
  assert.ok(Array.isArray(fromJson.views) && fromJson.views.length >= 6);
  assert.deepEqual(Object.keys(fromJson).sort(), ['title', 'views']);
});
