import { afterEach, beforeEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import {
  liveStates,
  peekLiveStates,
  resetStateMirrors,
} from '@/core/services/home-assistant/ha-state-mirror.utils';
import { closeAllSessions, sessionFor } from '@/core/services/home-assistant/ha-ws-pool.utils';
import type { HaHome } from '@/core/services/home-assistant/ha-server.utils';
import { advance, fakeSockets, flush, ok, type FakeWs } from './ha-ws.harness';

const HOME: HaHome = { id: 'main', baseUrl: 'http://ha.local:8123', token: 'SECRET' };
const MIN = 60_000;
const at = (s: number) => `2026-12-27T10:00:${String(s).padStart(2, '0')}.000000+00:00`;
const st = (id: string, state: string, s: number) => ({
  entity_id: id,
  state,
  attributes: { friendly_name: id },
  last_changed: at(s),
  last_updated: at(s),
  context: { id: 'c' },
});
const LIST = () => [
  st('light.a', 'on', 5),
  st('light.b', 'off', 5),
  st('light.c', 'on', 5),
  st('light.d', 'on', 5),
];

/** A Home Assistant that answers get_states with `states` (or fails, or holds the answer until `held` is called). */
function rig() {
  const ha = {
    states: LIST() as unknown[],
    gets: 0,
    fail: false,
    hold: false,
    held: null as null | (() => void),
  };
  const sockets = fakeSockets({
    script: (s, m) => {
      if (m.type !== 'get_states') return;
      ha.gets++;
      const answer = () =>
        ha.fail
          ? s.say({ id: m.id, type: 'result', success: false, error: { code: 'x' } })
          : ok(s, m, ha.states);
      if (ha.hold) ha.held = answer;
      else answer();
    },
  });
  const read = () => liveStates(HOME, sockets.WS);
  const started = async () => {
    assert.equal(read(), null); // the first call starts it in the background
    await flush();
    const snap = read();
    assert.ok(snap);
    return snap;
  };
  const change = (sock: FakeWs, data: Record<string, unknown>) =>
    sock.say({
      id: sock.of('subscribe_events')[0].id,
      type: 'event',
      event: { event_type: 'state_changed', data },
    });
  return { ha, ...sockets, read, started, change };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-27T10:00:00Z'));
  vi.spyOn(Math, 'random').mockReturnValue(0);
  vi.spyOn(console, 'error').mockImplementation(() => {}); // the session reports a lost connection (ha-log-throttle.utils.ts)
});
afterEach(() => {
  resetStateMirrors();
  closeAllSessions();
  vi.useRealTimers();
});

test('the first call starts the mirror and answers null; then the list is the one of get_states, in REST shape', async () => {
  const { ha, made, started } = rig();
  const snap = await started();
  assert.deepEqual(snap.list, ha.states);
  assert.equal(snap.syncedAt, Date.now());
  assert.equal(made.length, 1);
  assert.deepEqual(
    made[0].of('subscribe_events').map(({ type, event_type }) => ({ type, event_type })),
    [{ type: 'subscribe_events', event_type: 'state_changed' }],
  );
  assert.equal(ha.gets, 1);
});

test('events change, add and remove entities, keep the order, and bump the version; the list is rebuilt only then', async () => {
  const { made, read, started, change } = rig();
  const first = await started();
  assert.equal(read(), first); // nothing changed: the very same snapshot, the very same array
  change(made[0], {
    entity_id: 'light.a',
    old_state: st('light.a', 'on', 5),
    new_state: st('light.a', 'off', 6),
  });
  const second = read()!;
  assert.ok(second.version > first.version);
  assert.notEqual(second.list, first.list);
  assert.deepEqual(
    second.list.map((s) => (s as { state: string }).state),
    ['off', 'off', 'on', 'on'],
  );
  change(made[0], {
    entity_id: 'sensor.new',
    old_state: null,
    new_state: st('sensor.new', '1', 7),
  });
  change(made[0], { entity_id: 'light.b', old_state: st('light.b', 'off', 5), new_state: null });
  const third = read()!;
  assert.ok(third.version >= second.version + 2);
  assert.deepEqual(
    third.list.map((s) => (s as { entity_id: string }).entity_id),
    ['light.a', 'light.c', 'light.d', 'sensor.new'],
  );
  assert.equal(read(), third);
});

test('a malformed event changes nothing', async () => {
  const { made, read, started, change } = rig();
  const first = await started();
  const sock = made[0];
  const id = sock.of('subscribe_events')[0].id;
  for (const event of [null, 'x', [], {}, { data: null }, { data: {} }])
    sock.say({ id, type: 'event', event });
  change(sock, { entity_id: 5, new_state: {} });
  change(sock, { entity_id: 'light.a', new_state: 'on' });
  change(sock, { entity_id: 'light.a' });
  change(sock, { entity_id: 'light.zzz', new_state: null });
  assert.equal(read(), first);
});

test('events that arrive while the list is on its way are applied after it, unless the list is newer', async () => {
  const { ha, made, read, change } = rig();
  ha.hold = true;
  assert.equal(read(), null);
  await flush();
  assert.equal(read(), null); // the first list is not in yet
  const sock = made[0];
  change(sock, { entity_id: 'light.a', old_state: null, new_state: st('light.a', 'stale', 1) }); // older than the list: ignored
  change(sock, { entity_id: 'light.b', old_state: null, new_state: st('light.b', 'newer', 9) }); // newer: applied
  change(sock, {
    entity_id: 'sensor.fresh',
    old_state: null,
    new_state: st('sensor.fresh', '1', 9),
  }); // unknown to the list: added
  change(sock, { entity_id: 'light.c', old_state: st('light.c', 'on', 1), new_state: null }); // removal of an older incarnation: ignored
  change(sock, { entity_id: 'light.d', old_state: st('light.d', 'on', 5), new_state: null }); // removed after the list was read
  ha.held!();
  await flush();
  const states = Object.fromEntries(
    read()!.list.map((s) => [
      (s as { entity_id: string }).entity_id,
      (s as { state: string }).state,
    ]),
  );
  assert.deepEqual(states, {
    'light.a': 'on',
    'light.b': 'newer',
    'light.c': 'on',
    'sensor.fresh': '1',
  });
});

test('the full list is read again after 5 minutes, started by a call that is served the current copy meanwhile', async () => {
  const { ha, read, started } = rig();
  const first = await started();
  ha.states = [st('light.a', 'changed behind our back', 8)];
  await advance(4 * MIN + 59_000);
  assert.equal(read(), first);
  assert.equal(ha.gets, 1);
  await advance(1000);
  assert.equal(read(), first);
  await flush();
  assert.equal(ha.gets, 2);
  const next = read()!;
  assert.deepEqual(next.list, ha.states);
  assert.equal(next.syncedAt, Date.now());
  assert.ok(next.version > first.version);
});

test('a copy whose last full list is older than 6 minutes is not served, and comes back when Home Assistant answers again', async () => {
  const { ha, read, started } = rig();
  await started();
  ha.fail = true;
  await advance(4 * MIN + 59_000);
  assert.ok(read()); // the mirror is in use
  await advance(1000);
  assert.ok(read()); // the resync fails; the copy is still good
  await flush();
  await advance(59_000);
  assert.ok(read());
  await advance(2000);
  assert.equal(read(), null);
  ha.fail = false;
  await advance(30_000);
  assert.equal(read(), null);
  await flush();
  assert.ok(read());
});

test('null while the WebSocket is down; after the reconnect null until the new list is in, then it is current again', async () => {
  const { ha, made, read, started } = rig();
  await started();
  made[0].drop();
  assert.equal(read(), null);
  ha.states = [st('light.a', 'after the outage', 9)];
  ha.hold = true;
  await advance(1000); // the session reconnects by itself and subscribes again
  assert.equal(made.length, 2);
  assert.equal(made[1].of('subscribe_events').length, 1);
  assert.equal(read(), null);
  ha.held!();
  await flush();
  assert.deepEqual(read()!.list, ha.states);
});

test('nobody asking for 5 minutes unsubscribes and drops the copy; the session then closes; the next call starts again', async () => {
  const { made, read, started } = rig();
  await started();
  await advance(5 * MIN);
  assert.equal(made[0].of('unsubscribe_events').length, 1);
  assert.equal(peekLiveStates(HOME), null);
  await advance(5 * MIN);
  assert.equal(sessionFor(HOME.baseUrl, HOME.token, made[0].constructor as never).status, 'idle');
  assert.equal(made[0].closed, true);
  assert.equal(read(), null);
  await flush();
  assert.ok(read());
  assert.equal(made.length, 2);
});

test('peekLiveStates never starts a mirror and does not keep one alive', async () => {
  const { made, read, started } = rig();
  assert.equal(peekLiveStates(HOME), null);
  await flush();
  assert.equal(made.length, 0);
  const snap = await started();
  assert.equal(peekLiveStates(HOME), snap);
  for (let i = 0; i < 4; i++) {
    await advance(MIN);
    assert.ok(peekLiveStates(HOME));
  }
  await advance(MIN);
  assert.equal(peekLiveStates(HOME), null);
  assert.ok(read() === null);
});

test('with DOSHY_HA_SHARED_WS=off there is no mirror and no socket', async () => {
  vi.stubEnv('DOSHY_HA_SHARED_WS', 'off');
  const { made, read } = rig();
  assert.equal(read(), null);
  await flush();
  assert.equal(read(), null);
  assert.equal(peekLiveStates(HOME), null);
  assert.equal(made.length, 0);
});

test('an address that is not allowed for an extra home is never connected to', async () => {
  const { made, WS } = rig();
  const blocked: HaHome = { id: 'abc123', baseUrl: 'http://169.254.169.254', token: 'T' };
  assert.equal(liveStates(blocked, WS), null);
  await flush();
  assert.equal(liveStates(blocked, WS), null);
  await advance(31_000);
  assert.equal(liveStates(blocked, WS), null);
  await flush();
  assert.equal(made.length, 0);
});
