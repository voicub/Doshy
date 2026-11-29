import assert from 'node:assert/strict';
import { test } from 'vitest';
import { NO_SOURCES } from '@/features/energy/domain/energy.utils';
import { allCards, cleanMobileConfig } from '@/features/mobile/domain/mobile-dashboard.model';
import {
  MOBILE_TEMPLATES,
  buildTemplate,
  type BuiltTemplate,
} from '@/features/mobile/domain/mobile-templates.utils';
import {
  autoFill,
  niceCeil,
  powerRoles,
  smartEnergySources,
  smartFill,
  usefulSensors,
  type SmartContext,
  type SmartState,
} from '@/features/mobile/domain/mobile-smart.utils';

const st = (state: string, attributes: SmartState['attributes'] = {}): SmartState => ({
  state,
  attributes,
});
const num = (
  state: string,
  unit: string,
  device_class?: string,
  friendly_name?: string,
): SmartState =>
  st(state, {
    unit_of_measurement: unit,
    ...(device_class ? { device_class } : {}),
    ...(friendly_name ? { friendly_name } : {}),
  });

// a home shaped like the owner's: one whole-house meter, room climate sensors, an outdoor pair, lots of machine noise
const HOME: SmartContext['states'] = {
  'sensor.house_power_power': num('502', 'W', 'power', 'House power Power'),
  'sensor.house_power_energy': num('2602.4', 'kWh', 'energy', 'House power Energy'),
  'sensor.house_power_energy_cost': num('5.99', 'RON', 'monetary', 'sensor Cost'),
  'sensor.house_thermostat_power': num('0', 'W', 'power', 'House thermostat Power'),
  'sensor.office_dehumidifier_power': num('176', 'W', 'power', 'Office dehumidifier Power'),
  'sensor.office_pc_display_power': num('40', 'W', 'power', 'Office PC display Power'),
  'sensor.kitchen_climate_temperature': num(
    '22.1',
    '°C',
    'temperature',
    'Kitchen climate Temperature',
  ),
  'sensor.kitchen_climate_device_temperature': num(
    '22',
    '°C',
    'temperature',
    'Kitchen climate Temperature',
  ),
  'sensor.office_climate_temperature': num(
    '23.4',
    '°C',
    'temperature',
    'Office climate Temperature',
  ),
  'sensor.mean_temperature': num('22', '°C', 'temperature', 'Mean temperature'),
  'sensor.outside_temperature': num('7.2', '°C', 'temperature', 'Home Outside temperature'),
  'sensor.mean_humidity': num('56', '%', 'humidity', 'Mean humidity'),
  'sensor.outside_humidity': num('47', '%', 'humidity', 'Home Outside humidity'),
  'sensor.office_climate_humidity': num('56', '%', 'humidity', 'Office climate Humidity'),
  'sensor.kitchen_climate_pressure': num(
    '1001.5',
    'hPa',
    'atmospheric_pressure',
    'Kitchen climate Atmospheric pressure',
  ),
  'sensor.livingroom_climate_pressure': num(
    '1001.8',
    'hPa',
    'atmospheric_pressure',
    'Livingroom climate Atmospheric pressure',
  ),
  'sensor.voicus_iphone_pressure': num('1001.5', 'hPa', 'pressure', 'voicus_iphone Pressure'),
  'sensor.kitchen_climate_linkquality': num('80', 'lqi', undefined, 'Kitchen climate Linkquality'),
  'sensor.thor_cpu_usage': num('63', '%', undefined, 'thor CPU usage'),
  'sensor.nasty_memory_usage': num('24', 'GiB', 'data_size', 'Nasty Memory usage'),
  'sensor.ups_level': num('170', '%', 'battery', 'UPS Level'),
  'sensor.door_battery': num('100', '%', 'battery', 'Entry door Battery'),
  'sensor.broken': num('unavailable', '°C', 'temperature', 'Broken temperature'),
  'sensor.text': st('hello', { friendly_name: 'Text sensor' }),
  'sensor.bare': st('12'), // a number with no unit and no class: nothing says what it is
  'binary_sensor.entry_door_contact': st('on', {
    device_class: 'door',
    friendly_name: 'Entry door',
  }),
  'binary_sensor.patio_window': st('off', {
    device_class: 'window',
    friendly_name: 'Patio window',
  }),
  'binary_sensor.cpu_running': st('on', { device_class: 'running', friendly_name: 'Running' }),
  'camera.front': st('unavailable', { friendly_name: 'Front' }),
  'camera.garden': st('idle', { friendly_name: 'Garden' }),
  'climate.flat': st('heat', { friendly_name: 'Flat thermostat' }),
  'media_player.tv': st('idle', { friendly_name: 'TV' }),
  'media_player.plex': st('playing', { friendly_name: 'Plex' }),
  'media_player.speaker': st('unavailable', { friendly_name: 'Speaker' }),
  'media_player.off_tv': st('off', { friendly_name: 'Old TV' }),
  'scene.movie': st('2024-01-01', { friendly_name: 'Movie' }),
  'scene.dead': st('unavailable', { friendly_name: 'Dead' }),
  'light.sofa': st('on', { friendly_name: 'Sofa' }),
  'light.touchkio_display': st('on', { friendly_name: 'Wall display' }),
  'light.ap_led': st('off', { friendly_name: 'Access point LED' }),
};
const ctx = (over: Partial<SmartContext> = {}): SmartContext => ({ states: HOME, ...over });

test('only real, useful numeric sensors are candidates', () => {
  const ids = usefulSensors(HOME).map((s) => s.id);
  for (const bad of [
    'sensor.broken',
    'sensor.text',
    'sensor.bare',
    'sensor.kitchen_climate_linkquality',
    'sensor.thor_cpu_usage',
    'sensor.nasty_memory_usage',
    'sensor.kitchen_climate_device_temperature',
    'sensor.voicus_iphone_pressure',
    'sensor.ups_level',
    'binary_sensor.entry_door_contact',
  ])
    assert.ok(!ids.includes(bad), bad);
  assert.ok(ids.includes('sensor.house_power_power') && ids.includes('sensor.door_battery'));
});

test('the order is stable whatever order the states arrive in', () => {
  const reversed = Object.fromEntries(Object.entries(HOME).reverse());
  assert.deepEqual(
    usefulSensors(reversed).map((s) => s.id),
    usefulSensors(HOME).map((s) => s.id),
  );
  assert.deepEqual(
    smartFill('graph-climate', { states: reversed }),
    smartFill('graph-climate', ctx()),
  );
});

test('rooms put room-named sensors first, in the room order', () => {
  const rooms = [
    { id: 'a', name: 'Office' },
    { id: 'b', name: 'Kitchen' },
  ];
  const temps = usefulSensors(HOME, rooms)
    .filter((s) => s.cat === 'temperature' && !s.outdoor)
    .map((s) => s.id);
  assert.deepEqual(temps.slice(0, 2), [
    'sensor.office_climate_temperature',
    'sensor.kitchen_climate_temperature',
  ]);
});

test('the whole-house meter is found by name, not a plug or the thermostat', () => {
  assert.equal(powerRoles(ctx()).house, 'sensor.house_power_power');
  assert.deepEqual(smartFill('graph-power', ctx())?.entities, ['sensor.house_power_power']);
});

test('energy sources win over name guesses, only while that sensor exists', () => {
  const states = {
    ...HOME,
    'sensor.pv': num('1200', 'W', 'power', 'Roof'),
    'sensor.meter': num('300', 'W', 'power', 'Grid meter'),
  };
  const r = powerRoles({
    states,
    energy: { solar: 'sensor.pv', grid: 'sensor.meter', battery: 'sensor.gone' },
  });
  assert.deepEqual([r.solar, r.grid, r.battery], ['sensor.pv', 'sensor.meter', undefined]);
  assert.deepEqual(
    smartFill('graph-power', { states, energy: { solar: 'sensor.pv', grid: 'sensor.meter' } })
      ?.entities,
    ['sensor.house_power_power', 'sensor.pv', 'sensor.meter'],
  );
});

test("the appliance graph stacks every appliance's power, biggest first, and leaves out the house total", () => {
  const f = smartFill('graph-devices', ctx());
  assert.deepEqual(f?.entities, [
    'sensor.office_dehumidifier_power',
    'sensor.office_pc_display_power',
    'sensor.house_thermostat_power',
  ]);
  assert.equal(f?.options?.stack, true);
  const one = {
    'sensor.house_power_power': HOME['sensor.house_power_power'],
    'sensor.plug_power': num('20', 'W', 'power', 'Plug power'),
  };
  assert.equal(
    smartFill('graph-devices', { states: one }),
    null,
    'one appliance is not a breakdown',
  );
});

test('the climate graph pairs indoor with outdoor, temperature with humidity', () => {
  assert.deepEqual(smartFill('graph-climate', ctx())?.entities, [
    'sensor.mean_temperature',
    'sensor.outside_temperature',
    'sensor.mean_humidity',
    'sensor.outside_humidity',
  ]);
  assert.deepEqual(smartFill('graph-pressure', ctx())?.entities, [
    'sensor.kitchen_climate_pressure',
  ]);
});

test('a role the home cannot fill gives null, never an invented entity', () => {
  for (const r of ['gauge-battery', 'gauge-air', 'graph-air', 'stat-air', 'covers'] as const)
    assert.equal(smartFill(r, ctx()), null, r);
  assert.equal(smartFill('graph-power', { states: {} }), null);
  assert.equal(smartFill('cameras', { states: { 'camera.a': st('unavailable') } }), null);
});

test('gauges: power tops out at a round number above the reading, or above the observed peak', () => {
  assert.equal(smartFill('gauge-power', ctx())?.options?.max, 2000);
  assert.equal(
    smartFill('gauge-power', ctx({ peaks: { 'sensor.house_power_power': 3100 } }))?.options?.max,
    4000,
  );
  assert.equal(smartFill('gauge-temperature', ctx())?.entities?.[0], 'sensor.mean_temperature');
  const battery = smartFill('gauge-battery', {
    states: { ...HOME, 'sensor.home_battery_soc': num('64', '%', 'battery', 'Home battery SOC') },
    energy: { batterySoc: 'sensor.home_battery_soc' },
  });
  assert.deepEqual(battery?.entities, ['sensor.home_battery_soc']);
  assert.equal(
    smartFill('gauge-battery', ctx()),
    null,
    "a door sensor's battery is not the home battery",
  );
});

test('niceCeil rounds up to 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8 times a power of ten', () => {
  assert.deepEqual(
    [0.9, 1, 1.01, 2.4, 7, 9, 1506, 4001].map(niceCeil),
    [1, 1, 1.5, 2.5, 8, 10, 2000, 5000],
  );
});

test('lists: playing media first, working cameras only, room lights without device LEDs', () => {
  assert.deepEqual(
    smartFill('media', ctx())?.entities,
    ['media_player.plex'],
    'what is playing, not every idle speaker',
  );
  assert.deepEqual(
    smartFill('media', { states: { ...HOME, 'media_player.plex': st('idle') } })?.entities,
    ['media_player.plex', 'media_player.tv'],
    'nothing playing: a couple of players to start',
  );
  assert.deepEqual(smartFill('cameras', ctx())?.entities, ['camera.garden']);
  assert.deepEqual(smartFill('scenes', ctx())?.entities, ['scene.movie']);
  assert.deepEqual(smartFill('lights', ctx())?.entities, ['light.sofa']);
  assert.deepEqual(smartFill('quick', ctx())?.entities, ['scene.movie', 'light.sofa']);
  assert.equal(smartFill('quick', { states: {} }), null);
  assert.deepEqual(smartFill('sensors-security', ctx())?.entities, [
    'binary_sensor.entry_door_contact',
    'binary_sensor.patio_window',
  ]);
  const withMotion = { ...HOME, 'binary_sensor.hall_motion': st('on', { device_class: 'motion' }) };
  assert.ok(
    !smartFill('sensors-security', { states: withMotion })?.entities?.includes(
      'binary_sensor.hall_motion',
    ),
    'motion flips all day: not a door',
  );
});

test('the table lists batteries only when they run low', () => {
  const states = { ...HOME, 'sensor.low_battery': num('12', '%', 'battery', 'Remote battery') };
  const ids = smartFill('table', { states })?.entities ?? [];
  assert.ok(ids.includes('sensor.low_battery') && !ids.includes('sensor.door_battery'));
});

test("the 'also in the home' tiles lead with the biggest loads, not the plugs at 0 W", () => {
  assert.deepEqual(smartFill('sensors-other', ctx())?.entities, [
    'sensor.kitchen_climate_pressure',
    'sensor.house_power_power',
    'sensor.office_dehumidifier_power',
  ]);
});

test('counts stay bounded', () => {
  const many = Object.fromEntries(
    Array.from({ length: 200 }, (_, i) => [
      `sensor.room${i}_temperature`,
      num('20', '°C', 'temperature', `Room ${i} temperature`),
    ]),
  );
  assert.ok((smartFill('table', { states: many })?.entities?.length ?? 0) <= 60);
  assert.ok((smartFill('sensors-all', { states: many })?.entities?.length ?? 0) <= 16);
  assert.ok((smartFill('sensors-climate', { states: many })?.entities?.length ?? 0) <= 12);
});

test('shortcuts: the 3D home, the map, the other dashboards', () => {
  assert.deepEqual(
    smartFill('shortcuts', ctx({ dashboards: [{ id: 4, name: 'Rooms' }] }))?.roomIds,
    ['home', 'map', 'mobile:4'],
  );
});

test('an empty chart card follows the best pick; a card that has picks, or another kind, does not', () => {
  assert.deepEqual(autoFill({ kind: 'graph' }, ctx())?.entities, ['sensor.house_power_power']);
  assert.deepEqual(
    autoFill(
      { kind: 'graph' },
      { states: { 'sensor.t': num('20', '°C', 'temperature', 'Hall temperature') } },
    )?.entities,
    ['sensor.t'],
  );
  assert.equal(autoFill({ kind: 'gauge' }, ctx())?.options?.max, 2000);
  assert.ok((autoFill({ kind: 'sensors' }, ctx())?.entities?.length ?? 0) > 0);
  assert.equal(autoFill({ kind: 'graph', entities: ['sensor.x'] }, ctx()), null);
  assert.equal(autoFill({ kind: 'sensors', roomIds: ['kitchen'] }, ctx()), null);
  assert.equal(autoFill({ kind: 'lights' }, ctx()), null);
  assert.equal(autoFill({ kind: 'stat' }, { states: {} }), null);
});

test('with no energy sources picked the whole-house meter is the grid, with its counter and price', () => {
  const states = {
    ...HOME,
    'input_number.electricity_price': num('1.56', 'RON/kWh', undefined, 'Electricity price'),
  };
  const got = smartEnergySources(states, NO_SOURCES);
  assert.deepEqual(
    [got.grid, got.importKwh, got.price, got.currency],
    [
      'sensor.house_power_power',
      'sensor.house_power_energy',
      'input_number.electricity_price',
      'RON',
    ],
  );
  const saved = { ...NO_SOURCES, solar: 'sensor.pv' };
  assert.equal(smartEnergySources(states, saved), saved, 'what the owner picked is never replaced');
  assert.equal(smartEnergySources({}, NO_SOURCES), NO_SOURCES);
});

const names = (t: BuiltTemplate, tab: string) =>
  allCards({ tabs: t.tabs.filter((x) => x.name === tab) });

test("a template built with the home's states comes filled and leaves out what the home lacks", () => {
  const t = buildTemplate('command-center', [], ctx());
  const energy = names(t, 'Energy');
  assert.deepEqual(energy.find((c) => c.kind === 'graph')?.entities, ['sensor.house_power_power']);
  assert.ok(
    !energy.some((c) => c.kind === 'gauge' && c.entities?.[0]?.includes('battery')),
    'no battery gauge without a battery',
  );
  const climate = names(t, 'Climate');
  assert.ok(
    climate.some((c) => c.kind === 'graph' && c.entities?.includes('sensor.outside_temperature')),
  );
  assert.ok(!climate.some((c) => c.kind === 'covers'), 'no blinds in this home');
  assert.ok(
    names(t, 'People').some((c) => c.kind === 'cameras' && c.entities?.join() === 'camera.garden'),
  );
  for (const c of allCards(t))
    if (['graph', 'gauge', 'stat'].includes(c.kind))
      assert.ok(c.entities?.length, `${c.kind} ${c.title} has something to show`);
});

test('half-width cards always come in pairs, so no row has a hole', () => {
  for (const home of [ctx(), { states: {} }]) {
    for (const tpl of MOBILE_TEMPLATES) {
      for (const tab of buildTemplate(tpl.id, [], home).tabs) {
        let run = 0;
        for (const c of [...tab.cards, { size: 2 as const }]) {
          if (c.size === 1) run++;
          else {
            assert.equal(run % 2, 0, `${tpl.id} / ${tab.name}`);
            run = 0;
          }
        }
      }
    }
  }
});

test('without states a template is the same for every home, and every filled template survives cleaning', () => {
  const bare = buildTemplate('command-center');
  assert.ok(
    allCards(bare).every((c) => !c.entities),
    'no picks without states',
  );
  for (const tpl of MOBILE_TEMPLATES) {
    const b = buildTemplate(tpl.id, [{ id: 'r1', name: 'Hall' }], ctx());
    assert.deepEqual(
      cleanMobileConfig({
        tabs: b.tabs,
        layout: b.layout,
        style: b.style,
        motion: b.motion,
        accent: b.accent,
      }).tabs,
      b.tabs,
      tpl.id,
    );
  }
});

test('a home with nothing yields a dashboard that still has cards that draw themselves', () => {
  const t = buildTemplate('command-center', [], { states: {} });
  assert.ok(
    allCards(t).some((c) => c.kind === 'weather') && allCards(t).some((c) => c.kind === 'presence'),
  );
  assert.ok(
    !allCards(t).some((c) => c.kind === 'graph' || c.kind === 'gauge'),
    'nothing to chart, so no empty charts',
  );
});
