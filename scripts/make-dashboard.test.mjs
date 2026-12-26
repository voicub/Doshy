// The dashboard generator: the YAML writer and reader agree, the home is grouped by what exists, and no dashboard names an entity that is not in the input.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildDashboard } from './dashboard/build.mjs';
import { inferEntity } from './dashboard/infer.mjs';
import { byRoom, deviceName, labelled } from './dashboard/names.mjs';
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
  assert.deepEqual(h.cameras, [], 'cameras are off unless the config asks for them');
  assert.deepEqual(buildHome(entries, { ...OPTS, cameras: true }).cameras, [
    'camera.front_medium_resolution_channel',
    'camera.garden',
  ]);
  assert.ok(!h.players.includes('media_player.voice_assistant_media_player'));
  assert.deepEqual(h.doors, ['binary_sensor.front_door', 'binary_sensor.kitchen_window']);
  assert.deepEqual(h.batteries, ['sensor.door_battery', 'sensor.garden_battery']);
  assert.equal(h.energy.housePower, 'sensor.house_power');
  assert.equal(
    h.areas.map((a) => a.id).join(),
    'bathroom,bedroom,garden,kitchen,living_room',
    'sorted by name; garden holds what is named after it',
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

test('hidePlatforms leaves a platform out everywhere: by registry platform and, without one, by id', () => {
  const motion = (entity_id) => ({
    entity_id,
    state: 'off',
    attributes: { device_class: 'motion', friendly_name: entity_id },
  });
  const states = [
    motion('binary_sensor.ripple_kitchen_motion'),
    motion('binary_sensor.kitchen_zigbee_motion'),
    motion('binary_sensor.ripple_study_motion'),
    { entity_id: 'sensor.ripple_kitchen_signal', state: '1', attributes: {} },
    { entity_id: 'light.kitchen_lamp', state: 'off', attributes: {} },
    { entity_id: 'light.study_lamp', state: 'off', attributes: {} },
  ];
  const areas = [
    { id: 'kitchen', name: 'Kitchen' },
    { id: 'study', name: 'Study' },
  ];
  const entityArea = {
    'binary_sensor.ripple_kitchen_motion': 'kitchen',
    'binary_sensor.kitchen_zigbee_motion': 'kitchen',
    'binary_sensor.ripple_study_motion': 'study',
    'sensor.ripple_kitchen_signal': 'kitchen',
    'light.kitchen_lamp': 'kitchen',
    'light.study_lamp': 'study',
  };
  const registry = states.map((s) => ({
    id: s.entity_id,
    platform: s.entity_id.includes('ripple_') ? 'ripple_presence' : 'zha',
  }));
  const withRegistry = entriesFromStates(states, registry);
  const byId = entriesFromIds(states.map((s) => s.entity_id));
  const tellsPlatform = entriesFromIds(
    states.map((s) => ({
      id: s.entity_id,
      platform: s.entity_id.includes('ripple_') ? 'ripple_presence' : 'zha',
    })),
  );
  for (const input of [withRegistry, byId, tellsPlatform]) {
    const opts = { areas, entityArea, hidePlatforms: ['ripple_presence'] };
    const h = buildHome(input, opts);
    const text = JSON.stringify(buildDashboard(h, { title: 'Flat' }));
    assert.ok(!text.includes('ripple_'));
    assert.ok(text.includes('binary_sensor.kitchen_zigbee_motion'));
    assert.ok(!text.includes('""') && !text.includes('null'));
    // without the option the ripple sensors are there
    assert.ok(
      JSON.stringify(buildDashboard(buildHome(input, { areas, entityArea }), {})).includes(
        'ripple_',
      ),
    );
  }
  // another platform is never guessed from an id
  const other = buildHome(byId, { areas, entityArea, hidePlatforms: ['zha'] });
  assert.ok(JSON.stringify(buildDashboard(other, {})).includes('ripple_'));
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
  assert.deepEqual(parseArgs(['--url', 'http://localhost:3001', '--no-3d', '--out', 'x.yaml']), {
    url: 'http://localhost:3001',
    'no-3d': true,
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

const PLAN = { living_room: 'Living & kitchen', kitchen: 'Living & kitchen', bedroom: 'Bedroom' };
const roomHome = (extra = {}) => buildHome(entries, { ...OPTS, planRooms: PLAN, ...extra });
const cardsIn = (view) => view.sections.flatMap((s) => s.cards);
const framesIn = (view) => cardsIn(view).filter((c) => c.type === 'custom:doshy-card');

test('the views are Home, one per room by the slug of its area, then Energy, People, Maintenance and the Kiosk', () => {
  const h = roomHome();
  const paths = buildDashboard(h, {}).views.map((v) => v.path);
  assert.equal(paths[0], 'home');
  assert.deepEqual(paths.slice(1, 1 + h.areas.length), [
    'bathroom',
    'bedroom',
    'garden',
    'kitchen',
    'living-room',
  ]);
  assert.equal(paths.at(-1), 'kiosk');
  assert.ok(['energy', 'maintenance'].every((p) => paths.includes(p)));
});

test('a room never takes the path of a house view, and an area can be merged into another and renamed', () => {
  const areas = [...fixture.areas, { id: 'energy', name: 'Energy room' }];
  const withEnergy = buildHome([...entries, ...entriesFromIds(['light.energy_lamp'])], { areas });
  assert.equal(withEnergy.areas.find((a) => a.id === 'energy').path, 'energy-room');
  const merged = roomHome({
    mergeAreas: { kitchen: 'living_room' },
    areaNames: { living_room: 'Living & kitchen' },
  });
  assert.ok(!merged.areas.some((a) => a.id === 'kitchen'));
  const living = merged.areas.find((a) => a.id === 'living_room');
  assert.equal(living.name, 'Living & kitchen');
  assert.ok(merged.room(living).lights.includes('light.kitchen_counter'));
});

test('3D cards: one for the house, one per room that has a room in the plan, none when switched off', () => {
  const on = buildDashboard(roomHome(), { cards3d: true });
  const byPath = Object.fromEntries(on.views.map((v) => [v.path, framesIn(v).map((f) => f.view)]));
  assert.deepEqual(byPath.home, ['3d']);
  assert.deepEqual(byPath['living-room'], ['room:Living & kitchen']);
  assert.deepEqual(byPath.kitchen, ['room:Living & kitchen']);
  assert.deepEqual(byPath.bedroom, ['room:Bedroom']);
  assert.deepEqual(
    byPath.garden,
    [],
    'no room of the plan, no 3D card (the card would show the whole house)',
  );
  assert.deepEqual(byPath.kiosk, ['3d']);
  assert.ok(
    on.views.every((v) => framesIn(v).length <= 1),
    'never more than one iframe in a view',
  );
  const frame = framesIn(on.views[0])[0];
  assert.deepEqual([frame.interactive, frame.lazy, frame.height], [true, 'phone', '4/3']);
  assert.equal(framesIn(on.views.at(-1))[0].lazy, false, 'the wall screen shows the house at once');
  assert.ok(buildDashboard(roomHome(), {}).views.every((v) => framesIn(v).length === 0));
});

test('every room button and every way home opens a view of the dashboard', () => {
  const dashboard = buildDashboard(roomHome(), { dashboardPath: 'my-home' });
  const paths = new Set(dashboard.views.map((v) => v.path));
  const nav = [];
  JSON.stringify(dashboard, (k, v) => (k === 'navigation_path' ? (nav.push(v), v) : v));
  assert.ok(nav.length > 10);
  assert.ok(nav.every((p) => /^\/my-home\//.test(p) && paths.has(p.split('/')[2])));
  const room = dashboard.views.find((v) => v.path === 'bedroom');
  assert.ok(JSON.stringify(room).includes('/my-home/home'), 'a room has its way home');
});

test('a room holds what its area holds: the dehumidifier ring with its sensors, the fan, the leak, the readings', () => {
  const h = roomHome();
  const bedroom = buildDashboard(h, {}).views.find((v) => v.path === 'bedroom');
  const ring = cardsIn(bedroom).find((c) => c.type === 'custom:doshy-humidifier');
  assert.equal(ring.entity, 'humidifier.bedroom');
  assert.equal(ring.humidity_sensor, 'sensor.bedroom_humidity');
  const bath = buildDashboard(h, {}).views.find((v) => v.path === 'bathroom');
  const text = JSON.stringify(bath);
  for (const id of ['switch.bathroom_fan', 'switch.bathroom_light', 'binary_sensor.bathroom_leak'])
    assert.ok(text.includes(id), id);
  assert.ok(!JSON.stringify(bedroom).includes('switch.bathroom'), 'nothing of another room');
});

test('Maintenance names the room of every item and groups by room; the Home buttons read the live states', () => {
  const h = roomHome();
  assert.equal(labelled(h, 'binary_sensor.bathroom_leak'), 'Bathroom: Leak');
  assert.equal(labelled(h, 'sensor.house_power'), 'House power');
  assert.equal(deviceName('Washer Current Power'), 'Washer');
  const groups = byRoom(h, [
    'sensor.house_power',
    'light.bedroom_bed',
    'binary_sensor.bathroom_leak',
  ]);
  assert.deepEqual(
    groups.map((g) => g.room),
    ['Bathroom', 'Bedroom', null],
  );
  const home = buildDashboard(h, {}).views[0];
  const tiles = cardsIn(home).find(
    (c) => c.type === 'custom:doshy-quick' && c.items?.[0]?.tap_action,
  );
  const bedroomTile = tiles.items.find((i) => i.name === 'Bedroom');
  assert.match(bedroomTile.state, /states\('sensor\.bedroom_temperature'\)/);
  assert.match(bedroomTile.state, /is_state\('light\.bedroom_bed', 'on'\) \+ 0/);
});
