// The Homelab view of the generator: found from the registry's devices (Proxmox twins, hosts of guests, TrueNAS, network, Zigbee, UPS), never a button, never a camera, loud when the registry
// has no devices. The fixture is the shape of a real homelab (ids, names, classes, units, platforms, devices) with no values.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildDashboard } from './dashboard/build.mjs';
import { buildHome, entriesFromStates } from './dashboard/model.mjs';
import { compose } from './make-dashboard.mjs';

const fx = JSON.parse(readFileSync('test/fixtures/dashboard-synthetic-homelab.json', 'utf8'));
const CONFIG = {
  require: true,
  hosts: { thor: { name: 'Thor', where: 'in the rack' }, odin: { name: 'Odin' } },
  names: { 'ha.thor.housey.ro': 'Home Assistant' },
  truenas: { name: 'Nasty' },
};
const AREAS = [
  { id: 'homelab', name: 'Homelab' },
  { id: 'office', name: 'Office' },
];
// the owner's registry puts the Proxmox nodes (and their update entities) in the Office area
const ENTITY_AREA = {
  'light.rack_light': 'homelab',
  'update.office_thor_software_update': 'office',
  'update.office_odin_software_update_2': 'office',
};
const states = (drop = () => false) => fx.states.filter((s) => !drop(s.entity_id));
const home = (opts = {}, drop) =>
  buildHome(entriesFromStates(states(drop), fx.registry.entities), {
    areas: AREAS,
    entityArea: ENTITY_AREA,
    devices: fx.registry.devices,
    homelab: CONFIG,
    ...opts,
  });
const dashboard = (opts, drop) => {
  const h = home(opts, drop);
  return buildDashboard(h, { cards3d: false, dashboardPath: 'doshy-home' });
};
const data = (node) =>
  JSON.parse(JSON.stringify(node, (k, v) => (k.startsWith('# ') ? undefined : v)));
const view = (d, path) => data(d.views.find((v) => v.path === path));
const cardsOf = (v) => v.sections.flatMap((s) => s.cards);
const servicesCards = (v) => cardsOf(v).filter((c) => c.type === 'custom:doshy-services');
const idsIn = (node, out = []) => {
  if (typeof node === 'string') out.push(node);
  else if (Array.isArray(node)) node.forEach((n) => idsIn(n, out));
  else if (node && typeof node === 'object') Object.values(node).forEach((n) => idsIn(n, out));
  return out;
};

test('the Homelab view takes the place of the homelab room, in its place in the tab bar, with one icon', () => {
  const d = dashboard();
  const paths = d.views.map((v) => v.path);
  assert.ok(paths.includes('homelab'));
  const lab = view(d, 'homelab');
  assert.equal(lab.icon, 'mdi:server-network');
  assert.equal(lab.title, 'Homelab');
});

test('each guest is listed under the node the registry says hosts it; one set of every twin', () => {
  const lab = view(dashboard(), 'homelab');
  const byHost = servicesCards(lab).find((c) => c.name === 'Services' && c.layout === 'table');
  const names = (host) =>
    byHost.groups.find((g) => g.name.startsWith(host))?.items.map((i) => i.name);
  assert.deepEqual(names('Thor'), ['Docker', 'Home Assistant', 'Njord.housey.ro', 'Zoraxy']);
  assert.deepEqual(names('Odin'), ['Huginn', 'Nasty', 'Paperclip', 'PBS', 'Windows-11']);
  assert.equal(byHost.groups.length, 2, 'every guest has a host: no Cluster group');
  assert.ok(byHost.groups.find((g) => g.name.startsWith('Thor')).name.includes('in the rack'));
  const ids = idsIn(lab).filter((id) => /^(sensor|binary_sensor|update)\./.test(id));
  const twins = ids.filter((id) => /^[a-z_]+\.(thor|odin|docker|nasty|zoraxy|pbs)_.*_2$/.test(id));
  assert.deepEqual(twins, [], 'the second config entry copies (_2 ids) are not used');
  assert.ok(ids.includes('binary_sensor.docker_status'));
});

test('a guest whose host the registry does not agree on goes to Cluster; the config can name it', () => {
  const odd = fx.registry.devices.map((d) =>
    d.name === 'zoraxy' ? { ...d, viaDeviceId: undefined } : d,
  );
  const cards = (devices, config) =>
    servicesCards(view(buildDashboard(home({ devices, homelab: config }), {}), 'homelab'));
  const cluster = cards(odd, CONFIG)
    .find((c) => c.layout === 'table')
    .groups.find((g) => g.name === 'Cluster');
  assert.deepEqual(
    cluster.items.map((i) => i.name),
    ['Zoraxy'],
  );
  const named = cards(odd, { ...CONFIG, guestHost: { zoraxy: 'thor' } })
    .find((c) => c.layout === 'table')
    .groups.map((g) => g.name);
  assert.ok(!named.includes('Cluster'));
});

test('the Homelab view never offers a button, a switch or a camera, and has no raw ids on screen', () => {
  const lab = view(dashboard(), 'homelab');
  const ids = idsIn(lab).filter((s) => /^[a-z_]+\.[a-z0-9_]+$/.test(s));
  assert.ok(ids.length > 40);
  assert.deepEqual(
    ids.filter((id) => /^(button|switch|select|number|camera)\./.test(id)),
    [],
  );
  const text = JSON.stringify(lab);
  assert.ok(!/picture-entity|doshy-camera/.test(text));
  const names = cardsOf(lab).flatMap((c) => [
    ...(c.groups ?? []).flatMap((g) => g.items.map((i) => i.name)),
    ...(c.entities ?? []).flatMap((e) => (typeof e === 'object' ? [e.name] : [])),
  ]);
  assert.ok(names.every((n) => !n || !/^[a-z_]+\.[a-z0-9_]+$/.test(n)));
});

test('TrueNAS apps and services, pools, datasets and disks have their cards; an app carries its update', () => {
  const lab = view(dashboard(), 'homelab');
  const cards = servicesCards(lab);
  const apps = cards.find((c) => c.name === 'Nasty apps');
  assert.equal(apps.groups[0].items.length, 11);
  assert.ok(apps.groups[0].items.every((i) => i.kind === 'app' && i.update?.startsWith('update.')));
  const services = cards.find((c) => c.name === 'Nasty services');
  assert.deepEqual(services.groups[0].items.map((i) => i.name).slice(0, 3), [
    'FTP',
    'iSCSI',
    'NFS',
  ]);
  const bars = cardsOf(lab).filter((c) => c.type === 'custom:doshy-bar');
  assert.deepEqual(
    bars.map((c) => c.name),
    ['Free space by pool', 'Biggest datasets', 'Disk temperatures'],
  );
});

test('the status strip counts services, hosts, storage, backups and the network', () => {
  const lab = view(dashboard(), 'homelab');
  const strip = servicesCards(lab).find((c) => c.layout === 'compact');
  const groups = strip.groups.map((g) => g.name);
  for (const g of ['Services', 'Hosts', 'Storage', 'Backups', 'Network', 'Zigbee'])
    assert.ok(groups.includes(g), g);
  assert.equal(strip.groups.find((g) => g.name === 'Services').items.length, 9 + 11);
});

test('an UPS shows only when entities with ups in the id exist; the TrueNAS UPS service is not one', () => {
  const withUps = home();
  assert.ok(withUps.lab.rack.ups.length >= 1);
  const without = home({}, (id) => /smart_ups/.test(id));
  assert.deepEqual(without.lab.rack.ups, []);
  const lab = view(buildDashboard(without, {}), 'homelab');
  assert.ok(!JSON.stringify(lab).includes('UPS battery'));
  assert.ok(JSON.stringify(lab).includes('UPS service'), 'the TrueNAS service stays a service');
});

test('the Rack in 3D section: one rack frame at the top of the Homelab view, by name when the config has one, only with the 3D cards', () => {
  const frames = (opts, rackName) => {
    const lab = view(buildDashboard(home(opts), { cards3d: true, rackName }), 'homelab');
    return cardsOf(lab).filter((c) => c.type === 'custom:doshy-card');
  };
  const [first, ...more] = frames();
  assert.equal(more.length, 0, 'one iframe in the view');
  assert.equal(first.view, 'rack', 'no name: the first rack of the plan');
  assert.deepEqual(
    [first.interactive, first.lazy, first.panel, first.height],
    [true, 'phone', true, '16/9'],
  );
  assert.equal(frames({}, ' Wall rack ')[0].view, 'rack:Wall rack');
  const lab = view(buildDashboard(home(), { cards3d: true }), 'homelab');
  assert.equal(lab.sections[1].cards[0].heading, 'Rack in 3D', 'right after the header section');
  assert.equal(lab.sections[1].column_span, 2);
  const off = view(buildDashboard(home(), { cards3d: false, rackName: 'Wall rack' }), 'homelab');
  assert.equal(cardsOf(off).filter((c) => c.type === 'custom:doshy-card').length, 0);
});

test('without rack readings and without a name there is no rack frame; a name alone is enough', () => {
  const noRack = (id) => /rack_light|smart_ups|rack_temperature/.test(id);
  const h = home({}, noRack);
  const cards = (name) =>
    cardsOf(view(buildDashboard(h, { cards3d: true, rackName: name }), 'homelab')).filter(
      (c) => c.type === 'custom:doshy-card',
    );
  assert.equal(h.lab.rack, null);
  assert.equal(cards('').length, 0);
  assert.equal(cards('Wall rack')[0].view, 'rack:Wall rack');
});

test('the Homelab room button of Home counts the running services and opens the Homelab view', () => {
  const buttons = cardsOf(view(dashboard(), 'home')).find(
    (c) => c.type === 'custom:doshy-quick' && c.items?.some((i) => i.name === 'Homelab'),
  );
  const tile = buttons.items.find((i) => i.name === 'Homelab');
  assert.match(tile.state, /of 20 running/);
  assert.equal(tile.tap_action.navigation_path, '/doshy-home/homelab');
  assert.ok(!/°/.test(tile.state), 'a disk temperature is not the temperature of a room');
});

test('Maintenance lists the homelab updates under the Homelab label, named for what they update', () => {
  const m = view(dashboard(), 'maintenance');
  const rows = cardsOf(m)
    .flatMap((c) => (Array.isArray(c.entities) ? c.entities : []))
    .filter((e) => e.entity?.startsWith('update.'));
  const names = rows.map((r) => r.name);
  assert.ok(names.includes('Homelab: Sonarr app update'));
  assert.ok(names.includes('Homelab: Thor software update'));
  assert.ok(!rows.some((r) => /_2$/.test(r.entity)), 'no twin of a Proxmox update');
});

test('the Proxmox entities of the Office area are in the Homelab area, so no room page holds them', () => {
  const h = home();
  assert.ok(h.areas.some((a) => a.id === 'homelab'));
  assert.ok(!h.areas.some((a) => a.id === 'office'), 'the Office held only homelab entities');
});

test('cameras: off by default, one switch brings them back, never on the Homelab view', () => {
  const entries = [
    ...fx.states,
    { entity_id: 'camera.garden', attributes: { friendly_name: 'Garden' } },
  ];
  const build = (cameras) =>
    buildHome(entriesFromStates(entries, fx.registry.entities), {
      areas: [...AREAS, { id: 'garden', name: 'Garden' }],
      entityArea: { ...ENTITY_AREA, 'camera.garden': 'garden' },
      devices: fx.registry.devices,
      homelab: CONFIG,
      cameras,
    });
  assert.ok(!JSON.stringify(buildDashboard(build(false), {})).includes('camera.garden'));
  assert.ok(JSON.stringify(buildDashboard(build(true), {})).includes('camera.garden'));
  assert.ok(!JSON.stringify(view(buildDashboard(build(true), {}), 'homelab')).includes('camera.'));
});

test('without devices the generator says so when the config requires a Homelab view, and falls back to a room otherwise', () => {
  const input = {
    entries: entriesFromStates(fx.states, fx.registry.entities),
    areas: AREAS,
    entityArea: ENTITY_AREA,
    devices: [],
    energyDashboard: false,
  };
  assert.throws(
    () => compose(input, { homelab: { require: true } }, {}),
    /requires a Homelab view/,
  );
  const quiet = compose(input, { homelab: {} }, {});
  assert.ok(!JSON.stringify(quiet).includes('custom:doshy-services'));
});

test('the config names the rack of the 3D card with homelab.rackView, and cards3d switches it on', () => {
  const input = {
    entries: entriesFromStates(fx.states, fx.registry.entities),
    areas: AREAS,
    entityArea: ENTITY_AREA,
    devices: fx.registry.devices,
    energyDashboard: false,
  };
  const frameOf = (config) =>
    cardsOf(view(compose(input, config, {}), 'homelab')).find(
      (c) => c.type === 'custom:doshy-card',
    );
  assert.equal(
    frameOf({ cards3d: true, homelab: { ...CONFIG, rackView: 'Home rack' } }).view,
    'rack:Home rack',
  );
  assert.equal(frameOf({ cards3d: true, homelab: CONFIG }).view, 'rack');
  assert.equal(frameOf({ homelab: { ...CONFIG, rackView: 'Home rack' } }), undefined);
});
