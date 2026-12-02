import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  computeOccupancy,
  applyPrivacy,
  countLines,
  lineOf,
} from '@/features/occupancy/domain/occupancy.utils';
import { weightOf } from '@/features/occupancy/domain/occupancy-fusion.utils';
import { OCCUPIED_AT, parseOccupancySettings } from '@/features/occupancy/domain/occupancy.model';
import {
  MIN,
  NOW,
  SEC,
  ago,
  door,
  input,
  item,
  person,
  plan,
  room,
  st,
  states,
  wall,
} from '@test/features/occupancy/occupancy.fixture';

const conf = (over: Parameters<typeof input>[0], id: string, settings = {}) =>
  computeOccupancy(input(over, settings)).rooms.find((r) => r.roomId === id)?.confidence ?? 0;

const pir = (state: string, ms: number, id = 'binary_sensor.liv_motion') =>
  st(id, state, ago(ms), { device_class: 'motion', friendly_name: 'Living motion' });
const mm = (state: string, ms: number, id = 'binary_sensor.liv_presence') =>
  st(id, state, ago(ms), { device_class: 'occupancy', friendly_name: 'Living presence' });
const listing = (...ids: string[]) =>
  plan({
    rooms: [
      room('liv', 'Living room', 0, 0, 5, 4, { presenceEntities: ids }),
      room('kit', 'Kitchen', 5, 0, 4, 4),
    ],
  });

test('a presence sensor that is on makes the room occupied; one that went off fades with its half-life', () => {
  const p = listing('binary_sensor.liv_presence');
  const on = conf({ plan: p, states: states(mm('on', 5 * MIN)) }, 'liv');
  assert.ok(on >= 0.95);
  const justOff = conf({ plan: p, states: states(mm('off', 5 * SEC)) }, 'liv');
  assert.ok(justOff > OCCUPIED_AT, 'a radar that dropped out a moment ago still counts');
  const later = conf({ plan: p, states: states(mm('off', 2 * MIN)) }, 'liv');
  assert.ok(later < 0.01 + 0.05, 'a radar is a sure thing: after two minutes the room is empty');
});

test('a motion sensor keeps the room for minutes because it cannot see somebody sitting still, and "hold" stretches that', () => {
  const p = listing('binary_sensor.liv_motion');
  const s = states(pir('off', 90 * SEC));
  const normal = conf({ plan: p, states: s }, 'liv');
  const short = conf({ plan: p, states: s }, 'liv', { hold: 'short' });
  const long = conf({ plan: p, states: s }, 'liv', { hold: 'long' });
  assert.ok(short < OCCUPIED_AT && normal >= OCCUPIED_AT - 0.05 && long > normal);
  assert.ok(conf({ plan: p, states: states(pir('off', 20 * MIN)) }, 'liv') < 0.01);
});

test('independent evidence adds up (noisy OR): two weak signals beat one', () => {
  const p = listing('binary_sensor.liv_motion', 'binary_sensor.liv_presence');
  const both = conf(
    {
      plan: p,
      states: states(pir('off', 3 * MIN), mm('off', 30 * SEC, 'binary_sensor.liv_presence')),
    },
    'liv',
  );
  const one = conf({ plan: p, states: states(pir('off', 3 * MIN)) }, 'liv');
  assert.ok(both > one);
});

test('unknown and unavailable sensors say nothing', () => {
  const p = listing('binary_sensor.liv_presence');
  assert.equal(conf({ plan: p, states: states(mm('unavailable', MIN)) }, 'liv'), 0);
});

test('a room that did not list its sensors uses the presence sensors of its Home Assistant area', () => {
  const p = plan({ rooms: [room('liv', 'Living room', 0, 0, 5, 4, { areas: ['living'] })] });
  const c = conf(
    {
      plan: p,
      states: states(mm('on', MIN)),
      entityArea: { 'binary_sensor.liv_presence': 'living' },
    },
    'liv',
  );
  assert.ok(c >= 0.95);
});

test('a door that moved a moment ago hints at somebody passing but alone does not make a room occupied', () => {
  const p = plan({
    walls: [wall('w', 5, 0, 5, 4)],
    openings: [door('d', 'w', 'binary_sensor.hall_door')],
  });
  const s = states(st('binary_sensor.hall_door', 'on', ago(5 * SEC)));
  const r = computeOccupancy(input({ plan: p, states: s })).rooms;
  const liv = r.find((x) => x.roomId === 'liv');
  const kit = r.find((x) => x.roomId === 'kit');
  assert.ok((liv?.confidence ?? 0) > 0.1 && (liv?.confidence ?? 1) < OCCUPIED_AT);
  assert.ok((kit?.confidence ?? 0) > 0.1, 'both sides of the door hear it');
  const old = computeOccupancy(
    input({ plan: p, states: states(st('binary_sensor.hall_door', 'on', ago(5 * MIN))) }),
  );
  assert.equal(
    old.rooms.every((x) => x.confidence === 0),
    true,
  );
});

test('radar targets give positions and a count; the nearest rule gives a person a named place', () => {
  const sensor = item('s', 'sn_presence_wall', 2.5, 0.2, {
    entity: 'binary_sensor.liv_ld2450_presence',
  });
  const s = states(
    st('binary_sensor.liv_ld2450_presence', 'on', ago(MIN), { device_class: 'occupancy' }),
    st('sensor.liv_ld2450_target_1_x', '-500', '', { unit_of_measurement: 'mm' }),
    st('sensor.liv_ld2450_target_1_y', '1500', '', { unit_of_measurement: 'mm' }),
  );
  const out = computeOccupancy(input({ plan: plan({ items: [sensor] }), states: s }));
  const liv = out.rooms.find((r) => r.roomId === 'liv');
  assert.equal(liv?.targets.length, 1);
  assert.equal(liv?.count, 1);
  assert.equal(out.occupants.length, 1);
  assert.equal(out.occupants[0].kind, 'unknown', 'nobody is named: a silhouette');
});

test('a sensor reading of people the plan cannot name makes anonymous silhouettes, as many as the count', () => {
  const p = listing('binary_sensor.liv_presence');
  const s = states(
    st('binary_sensor.liv_presence', 'on', ago(MIN), {
      device_class: 'occupancy',
      target_count: 3,
    }),
  );
  const sensor = item('s', 'sn_ceiling_presence', 2, 2, { entity: 'binary_sensor.liv_presence' });
  const out = computeOccupancy(input({ plan: { ...p, items: [sensor] }, states: s }));
  assert.equal(out.occupants.filter((o) => o.roomId === 'liv').length, 3);
});

test('a person with a room sensor stands in that room with the sensor as evidence', () => {
  const ppl = [
    person('person.anna', 'Anna', {
      roomId: 'kit',
      roomName: 'Kitchen',
      source: 'sensor',
      sensor: 'sensor.anna_room',
    }),
  ];
  const out = computeOccupancy(
    input({
      resolutions: ppl,
      states: states(
        st('sensor.anna_room', 'kitchen', ago(3 * MIN), { friendly_name: 'Anna room' }),
      ),
    }),
  );
  const [a] = out.occupants;
  assert.equal(a.roomId, 'kit');
  assert.equal(a.kind, 'person');
  assert.match(a.evidence[0].text, /Anna room says Kitchen/);
  assert.equal(lineOf(a, NOW), 'Anna: Kitchen, 3 min');
});

test('a lone person with no room sensor goes to the one occupied room, but stays a guess if two rooms are equally busy', () => {
  const guess = person('person.bo', 'Bo', {
    roomId: 'liv',
    roomName: 'Living room',
    source: 'default',
  });
  const p = plan({
    rooms: [
      room('liv', 'Living room', 0, 0, 5, 4),
      room('off', 'Office', 0, 4, 5, 4, { presenceEntities: ['binary_sensor.off'] }),
      room('kit', 'Kitchen', 5, 0, 4, 4, { presenceEntities: ['binary_sensor.kit'] }),
    ],
  });
  const only = states(st('binary_sensor.off', 'on', ago(MIN), { device_class: 'occupancy' }));
  const a = computeOccupancy(input({ plan: p, states: only, resolutions: [guess] })).occupants.find(
    (o) => o.entity === 'person.bo',
  );
  assert.equal(a?.roomId, 'off');
  assert.equal(a?.source, 'fusion');
  const both = states(
    st('binary_sensor.off', 'on', ago(MIN), { device_class: 'occupancy' }),
    st('binary_sensor.kit', 'on', ago(MIN), { device_class: 'occupancy' }),
  );
  const b = computeOccupancy(input({ plan: p, states: both, resolutions: [guess] })).occupants.find(
    (o) => o.entity === 'person.bo',
  );
  assert.equal(b?.roomId, 'liv');
  assert.equal(b?.source, 'default');
  assert.ok((b?.confidence ?? 1) < 0.5);
});

test('privacy: counts mode and opted-out people lose their names and evidence but keep their place', () => {
  const ppl = [
    person('person.anna', 'Anna', {
      roomId: 'kit',
      roomName: 'Kitchen',
      source: 'sensor',
      sensor: 'sensor.anna_room',
    }),
  ];
  const s = states(st('sensor.anna_room', 'kitchen', ago(MIN)));
  const base = computeOccupancy(input({ resolutions: ppl, states: s })).occupants;
  const counts = applyPrivacy(base, parseOccupancySettings({ privacy: 'counts' }));
  assert.equal(counts[0].kind, 'unknown');
  assert.equal(counts[0].name, undefined);
  assert.equal(counts[0].entity, undefined);
  assert.deepEqual(counts[0].evidence, []);
  assert.equal(counts[0].roomId, 'kit');
  assert.doesNotMatch(JSON.stringify(counts), /anna/i);
  const optOut = applyPrivacy(base, parseOccupancySettings({ anonymous: ['person.anna'] }));
  assert.equal(optOut[0].kind, 'unknown');
  assert.deepEqual(countLines(counts), ['Kitchen: 1 person']);
  assert.equal(applyPrivacy(base, parseOccupancySettings({}))[0].kind, 'person');
});

test('settings read from anywhere fall back to the defaults and bound their lists', () => {
  assert.deepEqual(parseOccupancySettings(null), {
    privacy: 'names',
    hold: 'normal',
    anonymous: [],
  });
  const s = parseOccupancySettings({
    privacy: 'x',
    hold: 'long',
    anonymous: ['person.a', 'person.a', 'bad id', 7],
  });
  assert.deepEqual(s, { privacy: 'names', hold: 'long', anonymous: ['person.a'] });
});

test('the same sensors a day later describe a different moment: time is a parameter, not a clock', () => {
  const p = listing('binary_sensor.liv_motion');
  const s = states(pir('off', 30 * SEC));
  const then = computeOccupancy(input({ plan: p, states: s, now: NOW }));
  const later = computeOccupancy(input({ plan: p, states: s, now: NOW + 30 * MIN }));
  assert.ok((then.rooms.find((r) => r.roomId === 'liv')?.confidence ?? 0) > OCCUPIED_AT);
  assert.equal(later.rooms.find((r) => r.roomId === 'liv')?.confidence, 0);
  assert.equal(weightOf({ kind: 'motion', entity: 'x', on: true, at: 0, name: 'x' }, NOW, 1), 0.8);
});
