import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { homeHref, roomFromSearch } from '@/features/homes/domain/home-link.utils';
import {
  actionOf,
  ALL_CAP,
  autoCard,
  skyKey,
  compass,
  dayLabel,
  rangeBar,
  uvWords,
  greeting,
  weatherMood,
  brightnessPct,
  cardEntities,
  coverCan,
  mediaLine,
  peopleWords,
  planViewOf,
  roomTiles,
  shortNumber,
  stateWords,
  type Home,
} from '@/features/mobile/domain/mobile-view.utils';
import type { MobileCard } from '@/features/mobile/domain/mobile-dashboard.model';

const st = (entity_id: string, state: string, attributes: HAState['attributes'] = {}): HAState => ({
  entity_id,
  state,
  attributes,
});
const index = (...list: HAState[]) => Object.fromEntries(list.map((s) => [s.entity_id, s]));
const card = (kind: MobileCard['kind'], extra: Partial<MobileCard> = {}): MobileCard => ({
  id: 'c1',
  kind,
  size: 2,
  ...extra,
});

const states = index(
  st('light.kitchen', 'on', {
    friendly_name: 'Kitchen',
    brightness: 128,
    supported_color_modes: ['brightness'],
  }),
  st('light.hall', 'off', { friendly_name: 'Hall' }),
  st('light.desk', 'on', { friendly_name: 'Desk' }),
  st('sensor.kitchen_temp', '21.46', {
    friendly_name: 'Kitchen temp',
    device_class: 'temperature',
    unit_of_measurement: '°C',
  }),
  st('sensor.kitchen_hum', '48', { device_class: 'humidity', unit_of_measurement: '%' }),
  st('sensor.core_chip_temp', '65.6', {
    friendly_name: 'Zigbee chip temperature',
    device_class: 'temperature',
    unit_of_measurement: '°C',
  }), // sorts before the real one, must not win
  st('weather.home', 'partlycloudy', { friendly_name: 'Home' }),
  st('weather.other', 'sunny'),
);
const home = (over: Partial<Home> = {}): Home => ({
  states,
  plan: null,
  areas: [
    { id: 'kitchen', name: 'Kitchen' },
    { id: 'hall', name: 'Hall' },
    { id: 'garage', name: 'Garage' },
  ],
  entityArea: {
    'light.kitchen': 'kitchen',
    'sensor.kitchen_temp': 'kitchen',
    'sensor.core_chip_temp': 'kitchen',
    'sensor.kitchen_hum': 'kitchen',
    'light.hall': 'hall',
  },
  ...over,
});

test('picked entities are listed as picked, even one Home Assistant lost', () => {
  assert.deepEqual(
    cardEntities(card('lights', { entities: ['light.hall', 'light.gone'] }), home()),
    ['light.hall', 'light.gone'],
  );
});

test('a card with nothing picked follows everything of its kind, by name; sensors and notes stay empty', () => {
  assert.deepEqual(cardEntities(card('lights'), home()), [
    'light.desk',
    'light.hall',
    'light.kitchen',
  ]);
  assert.deepEqual(cardEntities(card('sensors'), home()), []);
  assert.deepEqual(cardEntities(card('weather'), home()), ['weather.home']);
});

test("picked rooms narrow a card to that room's devices of its kind", () => {
  assert.deepEqual(cardEntities(card('lights', { roomIds: ['kitchen'] }), home()), [
    'light.kitchen',
  ]);
});

test("'everything' is capped so a big home does not make a huge card", () => {
  const many = index(
    ...Array.from({ length: ALL_CAP + 10 }, (_, i) =>
      st(`light.l${String(i).padStart(3, '0')}`, 'off'),
    ),
  );
  assert.equal(cardEntities(card('lights'), home({ states: many })).length, ALL_CAP);
});

test('room tiles from Home Assistant areas show temperature, humidity and lights on; empty areas are left out', () => {
  const tiles = roomTiles(card('rooms'), home());
  assert.deepEqual(
    tiles.map((t) => t.id),
    ['kitchen', 'hall'],
  );
  assert.deepEqual(
    [tiles[0].temp, tiles[0].humidity, tiles[0].lightsOn, tiles[0].lights.length],
    ['21.5°C', '48%', 1, 1],
  );
  assert.deepEqual([tiles[1].temp, tiles[1].lightsOn], [undefined, 0]);
});

test("room tiles from a linked plan: its rooms in order, lights through furniture, the room's own sensors", () => {
  const plan = planViewOf({
    rooms: [
      { id: 'r1', name: 'Living', x: 0, y: 0, w: 4, h: 4, tempEntity: 'sensor.kitchen_temp' },
      { id: 'r2', name: 'Nook', x: 4, y: 0, w: 1, h: 1, parent: 'r1' },
    ],
    items: [{ id: 'i1', kind: 'lamp', x: 1, y: 1, entity: 'light.desk' }],
  });
  assert.ok(plan);
  const tiles = roomTiles(card('rooms'), home({ plan }));
  assert.deepEqual(
    tiles.map((t) => t.name),
    ['Living'],
    'an alcove is part of its room, not a tile',
  );
  assert.deepEqual([tiles[0].lights, tiles[0].temp], [['light.desk'], '21.5°C']);
  assert.deepEqual(
    roomTiles(card('rooms', { roomIds: ['r1', 'hall'] }), home({ plan })).map((t) => t.name),
    ['Living', 'Hall'],
    'a plan room and an area can be mixed',
  );
});

test('a saved plan is read defensively', () => {
  assert.equal(planViewOf(null), null);
  assert.equal(planViewOf({ rooms: [] }), null);
  const p = planViewOf({
    rooms: [{ id: 'a', name: 'A' }, { nope: 1 }, 'x'],
    items: [{ id: 3 }],
    scenes: 'junk',
  });
  assert.deepEqual([p?.rooms.length, p?.items.length], [1, 0]);
});

test('a linked plan carries walls, doors and windows, furniture sizes and room sensors for the floor plan', () => {
  const p = planViewOf({
    rooms: [{ id: 'r', name: 'R', presenceEntities: ['binary_sensor.p', 3], powerEntities: 'x' }],
    items: [{ id: 'i', kind: 'sofa', x: 1, y: 2, rot: 90, w: 2, d: -1, entity: 'light.a' }],
    walls: [
      { id: 'w1', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, thickness: 0.2, height: 0.9, level: 'L1' },
      { id: 'w2', a: { x: 0, y: 0 }, b: { x: 'x', y: 0 } },
      { id: 'w3', a: { x: 0, y: 0 }, b: { x: Infinity, y: 0 } },
    ],
    openings: [
      { id: 'o1', wallId: 'w1', t: 2, width: 0.9, type: 'door', sill: 5, height: 9 },
      { id: 'o2', wallId: 'w1', t: 0.5, width: 1, type: 'garage' },
    ],
  });
  assert.ok(p);
  assert.deepEqual(p.rooms[0].presenceEntities, ['binary_sensor.p']);
  assert.equal(p.rooms[0].powerEntities, undefined);
  assert.deepEqual([p.items[0].rot, p.items[0].w, p.items[0].d], [90, 2, 0]);
  assert.deepEqual(
    p.walls.map((w) => [w.id, w.style, w.thickness, w.height, w.level]),
    [['w1', 'plaster', 0.2, 0.9, 'L1']],
  );
  assert.deepEqual(
    p.openings.map((o) => [o.id, o.t, o.type, o.sill, o.height]),
    [['o1', 1, 'door', 0, 0]],
  );
  assert.deepEqual(planViewOf({ rooms: [], items: [] })?.walls, []);
});

test('a huge plan is cut to a size a phone can draw', () => {
  const walls = Array.from({ length: 2500 }, (_, n) => ({
    id: `w${n}`,
    a: { x: 0, y: 0 },
    b: { x: 1, y: 1 },
  }));
  const items = Array.from({ length: 4500 }, (_, n) => ({ id: `i${n}`, kind: 'lamp' }));
  const p = planViewOf({ rooms: [], items, walls });
  assert.deepEqual([p?.walls.length, p?.items.length], [2000, 4000]);
});

test('states are said in plain words', () => {
  assert.equal(stateWords(st('binary_sensor.d', 'on', { device_class: 'door' })), 'Open');
  assert.equal(stateWords(st('binary_sensor.d', 'off', { device_class: 'window' })), 'Closed');
  assert.equal(stateWords(st('sensor.t', '21.46', { unit_of_measurement: '°C' })), '21.5°C');
  assert.equal(stateWords(st('sensor.p', '230.4', { unit_of_measurement: 'V' })), '230 V');
  assert.equal(stateWords(st('cover.c', 'open', { current_position: 40 })), 'Open 40%');
  assert.equal(stateWords(st('light.l', 'unavailable')), 'Unavailable');
  assert.equal(stateWords(undefined), 'Not found');
  assert.equal(peopleWords(st('person.a', 'not_home')), 'Away');
  assert.equal(peopleWords(st('person.a', 'work')), 'Work');
  assert.equal(stateWords(st('weather.w', 'clear-night')), 'Clear night');
});

test('numbers on a tile are short and honest', () => {
  assert.equal(shortNumber('21.46'), '21.5');
  assert.equal(shortNumber('3.0'), '3');
  assert.equal(shortNumber('1234.6'), '1235');
  assert.equal(shortNumber('on'), null);
  assert.equal(shortNumber(''), null);
});

test('brightness reads as a percentage; off is 0 and a light without a level is full', () => {
  assert.equal(brightnessPct(st('light.a', 'on', { brightness: 255 })), 100);
  assert.equal(brightnessPct(st('light.a', 'on', { brightness: 1 })), 1);
  assert.equal(brightnessPct(st('light.a', 'off', { brightness: 200 })), 0);
  assert.equal(brightnessPct(st('light.a', 'on')), 100);
});

test("a player's line is its title and artist, else its state", () => {
  assert.equal(
    mediaLine(st('media_player.a', 'playing', { media_title: 'Song', media_artist: 'Band' })),
    'Song - Band',
  );
  assert.equal(mediaLine(st('media_player.a', 'off', { media_title: 'Old' })), 'Off');
});

test('a tap does the right thing for the domain, and nothing for what it must not touch', () => {
  assert.deepEqual(
    ['light.a', 'cover.a', 'scene.a', 'script.a', 'lock.a', 'sensor.a'].map(actionOf),
    ['toggle', 'cover', 'scene', 'scene', 'none', 'none'],
  );
});

test('links into the 3D home pin the plan and the room, and ignore a bad room', () => {
  assert.equal(homeHref(null), '/');
  assert.equal(homeHref(3), '/?plan=3');
  assert.equal(homeHref(3, 'r1'), '/?plan=3&room=r1');
  assert.equal(homeHref(null, 'bad id&x=1'), '/');
  assert.equal(roomFromSearch('?plan=3&room=r1'), 'r1');
  assert.equal(roomFromSearch('?room=<script>'), null);
  assert.equal(roomFromSearch(''), null);
});

test('a cover shows only the buttons it has', () => {
  assert.deepEqual(coverCan(st('cover.a', 'open', { supported_features: 3 })), {
    open: true,
    close: true,
    stop: false,
  });
  assert.deepEqual(coverCan(st('cover.a', 'open')), { open: true, close: true, stop: true });
});

test('inside Home Assistant the 3D home link is the embedded, tappable scene', () => {
  assert.equal(
    homeHref(3, 'r1', { embed: true, roomName: 'Living room' }),
    '/?plan=3&embed=1&interactive=1&view=room%3ALiving+room',
  );
  assert.equal(homeHref(null, undefined, { embed: true }), '/?embed=1&interactive=1');
});

test('the greeting and the sky follow the time and the weather', () => {
  assert.deepEqual([6, 13, 19, 2].map(greeting), [
    'Good morning',
    'Hello',
    'Good evening',
    'Good night',
  ]);
  assert.equal(weatherMood('sunny'), 'clear');
  assert.equal(weatherMood('sunny', true), 'night');
  assert.equal(weatherMood('lightning-rainy'), 'storm');
  assert.equal(weatherMood('something new'), 'cloud');
  assert.equal(weatherMood(undefined), 'cloud');
});

test("weather words: compass, UV, days and the week's range bar", () => {
  assert.deepEqual([0, 44, 200, 359, -90].map(compass), ['N', 'NE', 'S', 'N', 'W']);
  assert.deepEqual([1, 4, 7, 9, 12].map(uvWords), [
    'Low',
    'Moderate',
    'High',
    'Very high',
    'Extreme',
  ]);
  const now = new Date('2026-03-10T09:00:00');
  assert.deepEqual(
    ['2026-03-10', '2026-03-11'].map((d) => dayLabel(d, now)),
    ['Today', 'Tomorrow'],
  );
  assert.deepEqual(rangeBar(5, 15, 0, 20), { left: 25, width: 50 });
  assert.deepEqual(rangeBar(null, null, 0, 20), { left: 0, width: 0 });
});

test('the sky key changes only when the weather or daylight does', () => {
  const a = index(st('weather.home', 'rainy'), st('sun.sun', 'below_horizon'), st('light.x', 'on'));
  assert.equal(skyKey(a), 'rainy|1');
  assert.equal(skyKey(index(st('light.x', 'on'))), '|0');
});

test('a chart card with nothing picked draws the best pick; a card with picks is left alone', () => {
  const h = home();
  const auto = autoCard(card('graph'), h);
  assert.equal(auto.auto, true);
  assert.deepEqual(auto.card.entities, ['sensor.kitchen_temp', 'sensor.kitchen_hum']); // the chip's own temperature is noise
  const own = card('graph', { entities: ['sensor.kitchen_hum'], options: { range: '7d' } });
  assert.deepEqual(autoCard(own, h), { card: own, auto: false });
  assert.equal(
    autoCard(card('gauge', { options: { max: 40 } }), h).card.options?.max,
    40,
    "the card's own option wins",
  );
  assert.deepEqual(autoCard(card('graph'), home({ states: {} })), {
    card: card('graph'),
    auto: false,
  });
});
