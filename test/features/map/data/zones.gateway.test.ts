import assert from 'node:assert/strict';
import { test } from 'vitest';
import { fakeHa, HOME, type FakeHa } from './map-ha.harness';
import { ZonesGateway } from '@/features/map/data/zones.gateway';
import { MapError } from '@/features/map/domain/map.errors';

const GYM = { id: 'gym', name: 'Gym', latitude: 3, longitude: 4, radius: 50, passive: false, icon: '' };
const zonesOn = (ha: FakeHa) => new ZonesGateway(ha.gateway);

test('zones: list, create, update and delete send exactly the zone commands', async () => {
  let storage: unknown[] = [];
  const ha = fakeHa((c) => {
    if (c.type === 'zone/list') return { success: true, result: storage };
    if (c.type === 'zone/create') return (storage = [GYM]), { success: true, result: GYM };
    if (c.type === 'zone/update') return (storage = [{ ...GYM, radius: 75 }]), { success: true, result: storage[0] };
    return (storage = []), { success: true, result: null };
  });
  const zones = zonesOn(ha);
  assert.equal((await zones.list(HOME)).zones.length, 1);
  const made = await zones.create(HOME, { name: 'Gym', latitude: 3, longitude: 4, radius: 50 });
  assert.equal(made.zone.zoneId, 'gym');
  assert.equal(made.zone.editable, true);
  assert.equal((await zones.update(HOME, { zoneId: 'gym', radius: 75 })).zone.radius, 75);
  assert.deepEqual(await zones.delete(HOME, { zoneId: 'gym', confirm: true }), { ok: true });
  assert.ok(ha.sent.every((m) => ['zone/list', 'zone/create', 'zone/update', 'zone/delete'].includes(String(m.type))));
  assert.ok(ha.sent.every((m) => !('user_id' in m) && !('picture' in m)));
  assert.deepEqual(
    ha.sent.find((m) => m.type === 'zone/update'),
    { id: 1, type: 'zone/update', zone_id: 'gym', radius: 75 },
  );
});

test('zones: refusals never reach Home Assistant', async () => {
  const ha = fakeHa(() => ({ success: true, result: [] }));
  const zones = zonesOn(ha);
  for (const body of [
    { name: '', latitude: 0, longitude: 0, radius: 5 },
    { name: 'x', latitude: 99, longitude: 0, radius: 5 },
    { name: 'x', latitude: 0, longitude: 0, radius: 0 },
  ]) {
    await assert.rejects(zones.create(HOME, body), (e: unknown) => e instanceof MapError && e.status === 400);
  }
  await assert.rejects(zones.delete(HOME, { zoneId: 'gym' }), (e: unknown) => e instanceof MapError && /confirmation/.test(e.message));
  await assert.rejects(zones.update(HOME, { zoneId: 'gym' }), MapError);
  assert.equal(ha.sent.length, 0);
});

test('zones: a non-admin token still lists rows, read-only, with a plain reason', async () => {
  const ha = fakeHa(() => ({ success: false, error: { code: 'unauthorized' } }));
  const zones = zonesOn(ha);
  const r = await zones.list(HOME);
  assert.equal(r.zones.length, 1);
  assert.equal(r.zones[0].editable, false);
  assert.match(r.editError ?? '', /administrator/);
  await assert.rejects(
    zones.update(HOME, { zoneId: 'gym', radius: 5 }),
    (e: unknown) => e instanceof MapError && e.status === 403 && !/secret-token/.test(e.message),
  );
});

test('zones: not-editable, bad token and unreachable are plain sentences', async () => {
  const nf = fakeHa((c) => (c.type === 'zone/delete' ? { success: false, error: { code: 'not_found' } } : { success: true, result: [] }));
  await assert.rejects(
    zonesOn(nf).delete(HOME, { zoneId: 'yaml', confirm: true }),
    (e: unknown) => e instanceof MapError && e.status === 404 && /cannot be edited/.test(e.message),
  );
  const bad = fakeHa(() => ({ success: true }), { authInvalid: true });
  assert.match((await zonesOn(bad).list(HOME)).editError ?? '', /refused the access token/);
  const gone = fakeHa(() => 'close');
  assert.match((await zonesOn(gone).list(HOME)).editError ?? '', /unreachable/);
  await assert.rejects(
    zonesOn(gone).create(HOME, { name: 'x', latitude: 0, longitude: 0, radius: 5 }),
    (e: unknown) => e instanceof MapError && e.status === 502 && /unreachable/.test(e.message),
  );
});

test('zones: a zone that was saved but is not listed afterwards is a plain 502', async () => {
  const ha = fakeHa((c) => (c.type === 'zone/create' ? { success: true, result: { id: 'ghost' } } : { success: true, result: [] }));
  await assert.rejects(
    zonesOn(ha).create(HOME, { name: 'Gym', latitude: 3, longitude: 4, radius: 50 }),
    (e: unknown) => e instanceof MapError && e.status === 502 && /did not list it/.test(e.message),
  );
});

test('zones: a bad command answer is a plain 400 that never carries Home Assistant\'s own text', async () => {
  const ha = fakeHa(() => ({ success: false, error: { code: 'invalid_format' } }));
  await assert.rejects(
    zonesOn(ha).update(HOME, { zoneId: 'gym', radius: 5 }),
    (e: unknown) => e instanceof MapError && e.status === 400 && e.message === 'Home Assistant did not accept that change.',
  );
});
