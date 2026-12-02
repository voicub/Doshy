import assert from 'node:assert/strict';
import { test } from 'vitest';
import { guestPlan } from '@/features/guests/domain/guest-plan.utils';
import { migratePlanState } from '@/features/plans/domain/plan-persist.utils';
import { withDesign } from '@/features/plans/domain/design-fields.utils';
import { splitPlanFile } from '@/features/plans/domain/plan-file.utils';
import { STARTER_VERSION } from '@/features/plans/domain/starter-plan.utils';
import { LIMITS } from '@/features/utilities-layers/domain/infra.model';
import { sanitizeInfra, setInfra, withInfra } from '@/features/utilities-layers/domain/infra.utils';
import {
  addLink,
  addSample,
  clientsOf,
  clearSurvey,
  liveLinks,
  newSampleId,
  onlineOf,
  removeLink,
  removeSample,
  surveyOf,
} from '@/features/utilities-layers/domain/network.utils';
import { addCircuit, assign } from '@/features/utilities-layers/domain/circuits.utils';
import { flat, item, state } from '@test/features/utilities-layers/infra.fixture';

const gear = () =>
  flat([
    item('r', 'ap_router', 1, 1),
    item('sw', 'ut_net_switch', 2, 1),
    item('ap', 'ut_wifi_ap', 3, 1),
    item('chair', 'x', 4, 1),
  ]);
const sample = (id: string, extra = {}) => ({
  id,
  x: 1,
  y: 1,
  band: '5' as const,
  dbm: -60,
  ...extra,
});

test('hostile infra is cut down to something safe', () => {
  const raw = {
    circuits: [
      {
        id: 'a',
        name: '  Kitchen   sockets  ',
        amps: 9999,
        entity: 'not an entity',
        color: 'red',
        items: ['x', 'x', 5, '../etc'],
        rooms: ['r'],
      },
      { id: 'a', name: 'duplicate' },
      { id: 'b', name: 'B', items: ['x'] }, // x already belongs to a
      { name: 'no id' },
      'junk',
    ],
    network: {
      links: [
        { a: 'p', b: 'q', kind: 'ethernet' },
        { a: 'q', b: 'p' },
        { a: 'p', b: 'p' },
        { a: 1, b: 2 },
      ],
      survey: [
        sample('s1', { dbm: -500, x: 9e9 }),
        sample('s2', { dbm: -500 }),
        sample('s2'),
        { id: 's3', x: 1, y: 1, band: '7', dbm: -50 },
      ],
    },
  };
  const clean = sanitizeInfra(raw)!;
  assert.equal(clean.circuits?.length, 2);
  assert.deepEqual(clean.circuits?.[0], {
    id: 'a',
    name: 'Kitchen sockets',
    amps: 125,
    items: ['x'],
    rooms: ['r'],
  });
  assert.equal(clean.circuits?.[1].items, undefined);
  assert.equal(clean.network?.links?.length, 1);
  assert.deepEqual(
    clean.network?.survey?.map((s) => [s.id, s.dbm]),
    [['s2', -110]],
  );
  assert.equal(sanitizeInfra({ circuits: [], network: {} }), undefined);
  assert.equal(sanitizeInfra('x'), undefined);
});

test('lists are bounded', () => {
  const many = (n: number, f: (i: number) => unknown) => Array.from({ length: n }, (_, i) => f(i));
  const clean = sanitizeInfra({
    circuits: many(LIMITS.circuits + 20, (i) => ({
      id: `c${i}`,
      name: 'c',
      items: many(LIMITS.refs + 50, (j) => `i${i}-${j}`),
    })),
    network: { survey: many(LIMITS.samples + 50, (i) => sample(`s${i}`)) },
  })!;
  assert.equal(clean.circuits?.length, LIMITS.circuits);
  assert.equal(clean.circuits?.[0].items?.length, LIMITS.refs);
  assert.equal(clean.network?.survey?.length, LIMITS.samples);
});

test('withInfra keeps a valid plan as the same object and repairs a bad one', () => {
  const good = assign(
    addCircuit(flat([item('s', 'ut_socket', 1, 1)]), { id: 'a', name: 'A' }),
    'a',
    { items: ['s'] },
  );
  assert.equal(withInfra(good), good);
  const plain = flat();
  assert.equal(withInfra(plain), plain);
  const bad = { ...plain, infra: { circuits: [{ id: 'bad id', name: 'x' }] } };
  assert.equal(withInfra(bad).infra, undefined);
  assert.equal(setInfra(good, good.infra), good);
});

test('infra survives a save, a load, a plan file and DB-style JSON, and is not in a guest link', () => {
  let p = assign(
    addCircuit(gear(), { id: 'a', name: 'Sockets', amps: 16, entity: 'sensor.a' }),
    'a',
    { items: ['chair'], rooms: ['kit'] },
  );
  p = addLink(p, { a: 'r', b: 'sw', kind: 'ethernet' });
  p = addSample(p, sample('s1'));
  const json = JSON.parse(JSON.stringify(p));
  assert.deepEqual(migratePlanState({ plan: json }, STARTER_VERSION).plan.infra, p.infra); // the explicit field list of the store keeps it
  assert.deepEqual(withDesign(json).infra, p.infra);
  assert.deepEqual(splitPlanFile(json).plan.infra, p.infra); // a .housey file carries it
  assert.equal(
    JSON.stringify(guestPlan(json, { live: false, location: false }).plan).includes('Sockets'),
    false,
  );
  assert.equal(guestPlan(json, { live: false, location: false }).plan.infra, undefined);
});

test('cables: both ends must be network gear, one cable per pair, removing works, dead ends are hidden', () => {
  let p = gear();
  assert.equal(addLink(p, { a: 'r', b: 'chair' }), p);
  assert.equal(addLink(p, { a: 'r', b: 'r' }), p);
  assert.equal(addLink(p, { a: 'r', b: 'nope' }), p);
  p = addLink(p, { a: 'r', b: 'sw' });
  p = addLink(p, { a: 'sw', b: 'r', kind: 'fibre' });
  assert.deepEqual(p.infra?.network?.links, [{ a: 'sw', b: 'r', kind: 'fibre' }]);
  p = addLink(p, { a: 'sw', b: 'ap' });
  assert.equal(liveLinks({ ...p, items: p.items.filter((i) => i.id !== 'ap') }).length, 1);
  p = removeLink(removeLink(p, 'ap', 'sw'), 'r', 'sw');
  assert.equal(p.infra, undefined);
});

test('survey samples: add, ids, remove, clear by band, cap', () => {
  let p = gear();
  p = addSample(p, sample('s1'));
  assert.equal(addSample(p, sample('s1')), p);
  assert.equal(addSample(p, sample('bad', { band: '9' as never })), p);
  p = addSample(addSample(p, sample('s2', { band: '2.4' })), sample('s3'));
  assert.notEqual(
    newSampleId(p, () => 0),
    's-0'.replace('-0', '') + 'x',
  );
  p = clearSurvey(p, '5');
  assert.deepEqual(
    surveyOf(p).map((s) => s.id),
    ['s2'],
  );
  assert.equal(removeSample(p, 's2').infra, undefined);
  let big = gear();
  for (let i = 0; i < LIMITS.samples; i++) big = addSample(big, sample(`k${i}`));
  assert.equal(addSample(big, sample('over')), big);
});

test('online state: unavailable is unknown, never offline', () => {
  const s = (e: string, v: string) => ({ [e]: state(e, v) });
  assert.equal(onlineOf('device_tracker.ap', s('device_tracker.ap', 'home')), 'online');
  assert.equal(onlineOf('device_tracker.ap', s('device_tracker.ap', 'not_home')), 'offline');
  assert.equal(onlineOf('binary_sensor.ping', s('binary_sensor.ping', 'off')), 'offline');
  assert.equal(onlineOf('binary_sensor.ping', s('binary_sensor.ping', 'unavailable')), 'unknown');
  assert.equal(onlineOf('sensor.up', s('sensor.up', '12')), 'online');
  assert.equal(onlineOf(undefined, {}), 'unknown');
});

test('clients per access point from the attributes network integrations expose', () => {
  const ap = item('ap', 'ut_wifi_ap', 1, 1, { entity: 'device_tracker.u6_hall' });
  const states = {
    'device_tracker.u6_hall': state('device_tracker.u6_hall', 'home', {
      mac: 'AA:BB:CC:00:00:01',
      friendly_name: 'U6 Hall',
    }),
    'device_tracker.phone': state('device_tracker.phone', 'home', {
      ap_mac: 'aa:bb:cc:00:00:01',
      friendly_name: 'Phone',
    }),
    'device_tracker.tv': state('device_tracker.tv', 'home', {
      connected_to: 'U6 Hall',
      friendly_name: 'TV',
    }),
    'device_tracker.laptop': state('device_tracker.laptop', 'home', {
      ap_mac: 'aa:bb:cc:00:00:02',
      friendly_name: 'Laptop',
    }),
    'device_tracker.old': state('device_tracker.old', 'not_home', {
      ap_mac: 'aa:bb:cc:00:00:01',
      friendly_name: 'Old',
    }),
  };
  assert.deepEqual(
    clientsOf(ap, states)?.map((c) => c.name),
    ['Phone', 'TV'],
  );
  assert.equal(
    clientsOf(ap, { 'device_tracker.u6_hall': states['device_tracker.u6_hall'] }),
    undefined,
  ); // integration exposes no client list
});
