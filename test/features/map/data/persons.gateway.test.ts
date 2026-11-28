import assert from 'node:assert/strict';
import { test } from 'vitest';
import { fakeHa, HOME } from './map-ha.harness';
import { PersonsGateway } from '@/features/map/data/persons.gateway';
import { MapError } from '@/features/map/domain/map.errors';

test('persons: list reads storage, create/update send only name and trackers, delete needs confirm', async () => {
  let storage: unknown[] = [{ id: 'ann', name: 'Ann', user_id: 'u1', device_trackers: [], picture: '/x.png' }];
  const ha = fakeHa((c) => {
    if (c.type === 'person/list') return { success: true, result: { storage, config: [] } };
    if (c.type === 'person/create')
      return (storage = [...storage, { id: 'bob', name: 'Bob', device_trackers: ['device_tracker.phone'] }]), { success: true, result: { id: 'bob' } };
    if (c.type === 'person/update')
      return (storage = [{ id: 'ann', name: 'Ann B', device_trackers: ['device_tracker.phone'] }]), { success: true, result: {} };
    return { success: true, result: null };
  });
  const persons = new PersonsGateway(ha.gateway);
  const l = await persons.list(HOME);
  assert.deepEqual(l.persons.map((p) => [p.entityId, p.editable]), [['person.ann', true]]);
  assert.deepEqual(l.trackers, [{ entityId: 'device_tracker.phone', name: 'Phone' }]);
  assert.equal((await persons.create(HOME, { name: 'Bob', deviceTrackers: ['device_tracker.phone'] })).person.personId, 'bob');
  const u = await persons.update(HOME, { personId: 'ann', name: 'Ann B', deviceTrackers: ['device_tracker.phone'], user_id: 'evil', picture: 'evil' });
  assert.equal(u.person.name, 'Ann B');
  await assert.rejects(persons.update(HOME, { personId: 'ann', deviceTrackers: ['device_tracker.ghost'] }), (e: unknown) => e instanceof MapError && e.status === 400);
  await assert.rejects(persons.delete(HOME, { personId: 'ann' }), MapError);
  assert.deepEqual(await persons.delete(HOME, { personId: 'ann', confirm: true }), { ok: true });
  for (const m of ha.sent) {
    assert.ok(['person/list', 'person/create', 'person/update', 'person/delete'].includes(String(m.type)));
    assert.ok(!('user_id' in m) && !('picture' in m));
  }
  assert.deepEqual(
    ha.sent.find((m) => m.type === 'person/update'),
    { id: 1, type: 'person/update', person_id: 'ann', name: 'Ann B', device_trackers: ['device_tracker.phone'] },
  );
});

test('persons: a non-admin token still lists them, read-only, with a plain reason', async () => {
  const ha = fakeHa(() => ({ success: false, error: { code: 'unauthorized' } }));
  const r = await new PersonsGateway(ha.gateway).list(HOME);
  assert.deepEqual(r.persons.map((p) => [p.entityId, p.editable]), [['person.ann', false]]);
  assert.match(r.editError ?? '', /administrator/);
});

test('persons: a person from configuration.yaml is a plain 404 sentence when deleted', async () => {
  const ha = fakeHa((c) => (c.type === 'person/delete' ? { success: false, error: { code: 'not_found' } } : { success: true, result: { storage: [], config: [] } }));
  await assert.rejects(
    new PersonsGateway(ha.gateway).delete(HOME, { personId: 'yaml', confirm: true }),
    (e: unknown) => e instanceof MapError && e.status === 404 && /cannot be edited/.test(e.message),
  );
});
