import { afterEach, beforeEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { HaWsSession } from '@/core/services/home-assistant/ha-ws-session.utils';
import type { SocketFactory } from '@/core/services/home-assistant/ha-ws-socket.utils';
import { advance, fakeSockets, flush, ok, type FakeWs } from './ha-ws.harness';

const BASE = 'http://ha.local:8123';
const TOKEN = 'SECRET-TOKEN-123';
const SLOW = 'Home Assistant did not answer in time';
const UNREACHABLE = 'Could not reach Home Assistant';
const REFUSED = 'Home Assistant refused the token';
const SUBSCRIBE = { type: 'subscribe_events', event_type: 'state_changed' };

const make = (
  WS: SocketFactory,
  extra: { idleMs?: number; pingMs?: number; pongMs?: number } = {},
) => new HaWsSession({ base: BASE, token: TOKEN, WS, ...extra });
const answering = { script: (s: FakeWs, m: Record<string, unknown>) => ok(s, m, 'done') };

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0); // no jitter: the pauses are exact
  vi.spyOn(console, 'error').mockImplementation(() => {}); // the session reports a lost connection (ha-log-throttle.utils.ts)
});
afterEach(() => {
  vi.useRealTimers();
});

test('three concurrent commands share one socket, one handshake, and are answered out of order', async () => {
  const { WS, made } = fakeSockets();
  const s = make(WS);
  const all = Promise.all([
    s.command({ type: 'a' }, 'f'),
    s.command({ type: 'b' }, 'f'),
    s.command({ type: 'c' }, 'f'),
  ]);
  await flush();
  assert.equal(made.length, 1);
  assert.equal(made[0].url, 'ws://ha.local:8123/api/websocket');
  assert.deepEqual(made[0].sent, [
    { type: 'auth', access_token: TOKEN },
    { type: 'a', id: 1 },
    { type: 'b', id: 2 },
    { type: 'c', id: 3 },
  ]);
  for (const id of [3, 1, 2]) ok(made[0], { id }, `r${id}`);
  assert.deepEqual(await all, ['r1', 'r2', 'r3']);
  const later = s.command({ type: 'd' }, 'f');
  await flush();
  ok(made[0], { id: 4 }, 'late');
  assert.equal(await later, 'late');
  assert.equal(made.length, 1);
  assert.equal(made[0].of('auth').length, 1);
  assert.equal(s.status, 'ready');
});

test('commands wait for the handshake, which is answered once', async () => {
  const { WS, made } = fakeSockets({ manual: true });
  const p = make(WS).command({ type: 'x' }, 'f');
  const [sock] = made;
  assert.deepEqual(sock.sent, []);
  sock.say({ type: 'auth_required' });
  sock.say({ type: 'auth_required' });
  assert.deepEqual(sock.sent, [{ type: 'auth', access_token: TOKEN }]);
  sock.say({ type: 'auth_ok' });
  assert.deepEqual(sock.sent.at(-1), { type: 'x', id: 1 });
  ok(sock, { id: 1 }, 'R');
  assert.equal(await p, 'R');
});

test('a command that is not answered fails alone, by default after 12 seconds, and leaves the socket and the others alone', async () => {
  const { WS, made } = fakeSockets();
  const s = make(WS);
  const quick = assert.rejects(s.command({ type: 'quick' }, 'f', 1000), { message: SLOW });
  const other = s.command({ type: 'other' }, 'f', 20_000);
  let fate = 'pending';
  void s.command({ type: 'dflt' }, 'f').catch((e: Error) => (fate = e.message));
  await flush();
  await advance(1000);
  await quick;
  assert.equal(made.length, 1);
  assert.equal(made[0].closed, false);
  assert.equal(s.status, 'ready');
  ok(made[0], { id: 1 }, 'ignored: that command timed out'); // a late answer harms nobody
  await advance(10_999);
  assert.equal(fate, 'pending');
  await advance(1);
  assert.equal(fate, SLOW);
  ok(made[0], { id: 2 }, 'other');
  assert.equal(await other, 'other');
  assert.equal(made.length, 1);
});

test('a failed result rejects with the caller sentence and the code of Home Assistant', async () => {
  const { WS } = fakeSockets({
    script: (s, m) =>
      s.say({
        id: m.id,
        type: 'result',
        success: false,
        error: { code: 'not_found', message: 'internal' },
      }),
  });
  await assert.rejects(
    make(WS).command({ type: 'x' }, 'could not do it'),
    (e: Error & { haCode?: string }) => e.message === 'could not do it' && e.haCode === 'not_found',
  );
});

test('a refused token ends the session quietly: no reconnect, new commands fail at once, one more attempt after 10 minutes', async () => {
  const { WS, made } = fakeSockets({ manual: true });
  const s = make(WS);
  const first = assert.rejects(s.command({ type: 'x' }, 'f'), { message: REFUSED });
  made[0].say({ type: 'auth_required' });
  made[0].say({ type: 'auth_invalid' });
  await first;
  assert.equal(s.status, 'refused');
  assert.equal(made[0].closed, true);
  await assert.rejects(s.command({ type: 'y' }, 'f'), { message: REFUSED });
  await advance(10 * 60_000 - 1);
  assert.equal(s.status, 'refused');
  await advance(1);
  assert.equal(s.status, 'idle');
  const again = assert.rejects(s.command({ type: 'z' }, 'f'), { message: REFUSED });
  assert.equal(made.length, 2);
  made[1].say({ type: 'auth_required' });
  made[1].say({ type: 'auth_invalid' });
  await again;
  assert.equal(s.status, 'refused');
  assert.equal(made.length, 2);
});

test('while Home Assistant is down commands fail at once and nothing reconnects (no retry storm)', async () => {
  const { WS, made } = fakeSockets({ manual: true });
  const s = make(WS);
  const first = assert.rejects(s.command({ type: 'x' }, 'f'), { message: UNREACHABLE });
  made[0].fail();
  await first;
  assert.equal(s.status, 'backoff');
  for (let i = 0; i < 20; i++)
    await assert.rejects(s.command({ type: 'x' }, 'f'), { message: UNREACHABLE });
  assert.equal(made.length, 1);
});

test('a lost connection fails what is pending, with the reason', async () => {
  for (const [lose, message] of [
    [(s: FakeWs) => s.drop(), 'Connection closed'],
    [(s: FakeWs) => s.fail(), UNREACHABLE],
  ] as const) {
    const { WS, made } = fakeSockets();
    const s = make(WS);
    const all = Promise.all([
      s.command({ type: 'a' }, 'f', 60_000),
      s.command({ type: 'b' }, 'f', 60_000),
    ]);
    const rejected = assert.rejects(all, { message });
    await flush();
    lose(made[0]);
    await rejected;
    assert.equal(made[0].closed, true);
    assert.equal(s.status, 'backoff');
  }
});

test('the pause after a failure grows 1, 2, 4 ... 30 seconds and is forgiven after 30 seconds of a ready connection', async () => {
  const { WS, made } = fakeSockets(answering);
  const s = make(WS);
  const failThenWait = async (pause: number) => {
    const r = assert.rejects(s.command({ type: 'x' }, 'f'));
    made.at(-1)!.drop(); // before the handshake: a failed connect
    await r;
    assert.equal(s.status, 'backoff');
    await advance(pause - 1);
    assert.equal(s.status, 'backoff');
    await advance(1);
    assert.equal(s.status, 'idle');
  };
  const dropAfterReady = async (readyMs: number, pause: number) => {
    await s.command({ type: 'x' }, 'f');
    await advance(readyMs);
    assert.equal(s.status, 'ready');
    made.at(-1)!.drop();
    assert.equal(s.status, 'backoff');
    await advance(pause - 1);
    assert.equal(s.status, 'backoff');
    await advance(1);
  };
  for (const pause of [1000, 2000, 4000, 8000, 15_000, 15_000, 15_000]) await failThenWait(pause);
  await dropAfterReady(29_999, 15_000); // not ready long enough: still the longest pause
  await dropAfterReady(30_000, 1000); // 30 seconds were enough: the next failure starts at one second again
  await dropAfterReady(0, 2000);
});

test('the jitter adds up to 20 percent to a pause', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
  const { WS, made } = fakeSockets();
  const s = make(WS);
  const r = assert.rejects(s.command({ type: 'x' }, 'f'));
  made[0].drop();
  await r;
  await advance(1197);
  assert.equal(s.status, 'backoff');
  await advance(2);
  assert.equal(s.status, 'idle');
});

test('a connect that never answers is given up after the pong time', async () => {
  const { WS, made } = fakeSockets({ manual: true });
  const s = make(WS);
  const r = assert.rejects(s.command({ type: 'x' }, 'f', 60_000), { message: UNREACHABLE });
  await advance(9_999);
  assert.equal(s.status, 'connecting');
  await advance(1);
  await r;
  assert.equal(made[0].closed, true);
  assert.equal(s.status, 'backoff');
});

test('a constructor that throws is a failed connect', async () => {
  class Broken {
    constructor() {
      throw new Error(`no socket for ${TOKEN}`);
    }
  }
  const s = make(Broken as unknown as SocketFactory);
  await assert.rejects(s.command({ type: 'x' }, 'f'), { message: UNREACHABLE });
  assert.equal(s.status, 'backoff');
});

test('a session with a subscription reconnects by itself, subscribes again and calls onOpen again', async () => {
  const { WS, made } = fakeSockets();
  const s = make(WS);
  const events: unknown[] = [];
  let opened = 0;
  const off = s.subscribe(
    SUBSCRIBE,
    (e) => events.push(e),
    () => opened++,
  );
  await flush();
  assert.deepEqual(made[0].sent, [
    { type: 'auth', access_token: TOKEN },
    { ...SUBSCRIBE, id: 1 },
  ]);
  assert.equal(opened, 1);
  made[0].say({ id: 1, type: 'event', event: { n: 1 } });
  made[0].say({ id: 99, type: 'event', event: { n: 2 } });
  assert.deepEqual(events, [{ n: 1 }]);
  made[0].drop();
  assert.equal(s.status, 'backoff');
  await advance(1000);
  assert.equal(made.length, 2);
  assert.equal(s.status, 'ready');
  assert.deepEqual(made[1].sent, [
    { type: 'auth', access_token: TOKEN },
    { ...SUBSCRIBE, id: 1 },
  ]);
  assert.equal(opened, 2);
  made[1].say({ id: 1, type: 'event', event: { n: 3 } });
  assert.deepEqual(events, [{ n: 1 }, { n: 3 }]);
  let second = 0;
  s.subscribe(
    { type: 'subscribe_entities' },
    () => {},
    () => second++,
  ); // while ready: sent and opened at once
  assert.deepEqual(made[1].sent.at(-1), { type: 'subscribe_entities', id: 2 });
  assert.equal(second, 1);
  off();
  off();
  assert.deepEqual(made[1].of('unsubscribe_events'), [
    { type: 'unsubscribe_events', subscription: 1, id: 3 },
  ]);
});

test('a listener that throws does not take the connection down', async () => {
  const { WS, made } = fakeSockets();
  const s = make(WS);
  const seen: unknown[] = [];
  s.subscribe(
    SUBSCRIBE,
    () => {
      throw new Error('bad listener');
    },
    () => {
      throw new Error('bad onOpen');
    },
  );
  await flush();
  made[0].say({ id: 1, type: 'event', event: {} });
  s.subscribe({ type: 'other' }, (e) => seen.push(e));
  made[0].say({ id: 2, type: 'event', event: 'x' });
  assert.deepEqual(seen, ['x']);
  assert.equal(s.status, 'ready');
});

test('a silent connection is pinged after 30 seconds and closed when nothing at all comes back within 10', async () => {
  const { WS, made } = fakeSockets({ pong: false, script: () => {} });
  const s = make(WS);
  const r = assert.rejects(s.command({ type: 'x' }, 'f', 120_000), {
    message: 'Connection closed',
  });
  await flush();
  await advance(29_999);
  assert.equal(made[0].of('ping').length, 0);
  await advance(1);
  assert.deepEqual(made[0].of('ping'), [{ id: 2, type: 'ping' }]);
  await advance(9_999);
  assert.equal(s.status, 'ready');
  await advance(1);
  await r;
  assert.equal(made[0].closed, true);
  assert.equal(s.status, 'backoff');
});

test('answered pings and any traffic keep a connection', async () => {
  const { WS, made } = fakeSockets();
  const s = make(WS, { pingMs: 1000, pongMs: 500 });
  const sub = s.subscribe(SUBSCRIBE, () => {});
  await flush();
  await advance(3500);
  assert.equal(made[0].of('ping').length, 3);
  assert.equal(s.status, 'ready');
  sub();
  const busy = fakeSockets();
  const t = make(busy.WS, { pingMs: 1000, pongMs: 500 });
  t.subscribe(SUBSCRIBE, () => {});
  await flush();
  for (let i = 0; i < 10; i++) {
    await advance(800);
    busy.made[0].say({ id: 1, type: 'event', event: {} });
  }
  assert.equal(busy.made[0].of('ping').length, 0);
});

test('a session nobody needs closes its socket after 5 minutes and reconnects for the next command', async () => {
  const { WS, made } = fakeSockets(answering);
  const s = make(WS);
  await s.command({ type: 'x' }, 'f');
  await advance(4 * 60_000);
  await s.command({ type: 'y' }, 'f'); // a command starts the 5 minutes again
  await advance(5 * 60_000 - 1);
  assert.equal(s.status, 'ready');
  await advance(1);
  assert.equal(s.status, 'idle');
  assert.equal(made[0].closed, true);
  await s.command({ type: 'z' }, 'f');
  assert.equal(made.length, 2);
});

test('a subscription keeps the session open until it is removed', async () => {
  const { WS, made } = fakeSockets();
  const s = make(WS);
  const off = s.subscribe(SUBSCRIBE, () => {});
  await advance(30 * 60_000);
  assert.equal(s.status, 'ready');
  off();
  await advance(5 * 60_000);
  assert.equal(s.status, 'idle');
  assert.equal(made[0].closed, true);
});

test('close() fails what is pending, stops every timer and never reconnects', async () => {
  const { WS, made } = fakeSockets({ script: () => {} });
  const s = make(WS);
  s.subscribe(SUBSCRIBE, () => {});
  const r = assert.rejects(s.command({ type: 'x' }, 'f', 60_000), { message: 'Connection closed' });
  await flush();
  s.close();
  await r;
  assert.equal(made[0].closed, true);
  assert.equal(s.status, 'idle');
  await assert.rejects(s.command({ type: 'y' }, 'f'), { message: 'Connection closed' });
  await advance(3_600_000);
  assert.equal(made.length, 1);
});

test('the token is in no error, whatever went wrong, and not in a property of the session', async () => {
  const reasonOf = (p: Promise<unknown>) =>
    p.then(
      () => 'resolved',
      (e: Error) => JSON.stringify({ ...e, message: e.message, stack: e.stack }),
    );
  const reasons: Promise<string>[] = [];
  const manual = fakeSockets({ manual: true });
  const refused = make(manual.WS);
  reasons.push(reasonOf(refused.command({ type: 'x' }, 'f')));
  manual.made[0].say({ type: 'auth_required' });
  manual.made[0].say({ type: 'auth_invalid' });
  const silent = fakeSockets({ script: () => {} });
  const slow = make(silent.WS);
  reasons.push(reasonOf(slow.command({ type: 'x' }, 'f', 100)));
  reasons.push(reasonOf(slow.command({ type: 'y' }, 'f', 60_000)));
  const failing = fakeSockets({
    script: (s, m) =>
      s.say({ id: m.id, type: 'result', success: false, error: { code: 'c', message: TOKEN } }),
  });
  reasons.push(reasonOf(make(failing.WS).command({ type: 'x' }, 'f')));
  await flush();
  await advance(100);
  silent.made[0].fail();
  const out = await Promise.all(reasons);
  assert.equal(out.length, 4);
  for (const text of out) assert.ok(!text.includes(TOKEN), text);
  for (const s of [refused, slow]) {
    assert.ok(!Object.values(s).includes(TOKEN));
    assert.ok(!JSON.stringify(Object.keys(s)).includes(TOKEN));
  }
});
