import { afterEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { MAX_HOMES } from '@/core/services/home-assistant/ha-connections.utils';
import {
  closeAllSessions,
  sessionFor,
  sharedWsEnabled,
} from '@/core/services/home-assistant/ha-ws-pool.utils';
import { fakeSockets, ok } from './ha-ws.harness';

afterEach(() => {
  closeAllSessions();
});

const closed = (s: { command: (c: Record<string, unknown>, f: string) => Promise<unknown> }) =>
  assert.rejects(s.command({ type: 'x' }, 'f'), { message: 'Connection closed' });

test('the shared sessions are on unless DOSHY_HA_SHARED_WS is off, read at call time', () => {
  vi.stubEnv('DOSHY_HA_SHARED_WS', undefined);
  assert.equal(sharedWsEnabled(), true);
  vi.stubEnv('DOSHY_HA_SHARED_WS', 'off');
  assert.equal(sharedWsEnabled(), false);
  vi.stubEnv('DOSHY_HA_SHARED_WS', 'on');
  assert.equal(sharedWsEnabled(), true);
});

test('one session per address, token and socket class', () => {
  const { WS } = fakeSockets();
  const other = fakeSockets().WS;
  const a = sessionFor('http://a:8123', 't1', WS);
  assert.equal(sessionFor('http://a:8123', 't1', WS), a);
  assert.notEqual(sessionFor('http://b:8123', 't1', WS), a);
  assert.notEqual(sessionFor('http://a:8123', 't1', other), a);
});

test('two homes at one address with different tokens each keep their own session and open socket', async () => {
  const { WS, made } = fakeSockets({ script: (s, m) => ok(s, m, 'done') });
  const main = sessionFor('http://a:8123', 'main-token', WS);
  const extra = sessionFor('http://a:8123', 'extra-token', WS);
  assert.notEqual(extra, main);
  for (let i = 0; i < 3; i++) {
    assert.equal(sessionFor('http://a:8123', 'main-token', WS), main); // each page keeps asking: nothing is closed or recreated
    assert.equal(sessionFor('http://a:8123', 'extra-token', WS), extra);
    assert.equal(await main.command({ type: 'x' }, 'f'), 'done');
    assert.equal(await extra.command({ type: 'x' }, 'f'), 'done');
  }
  assert.equal(made.length, 2);
  assert.deepEqual(
    made.map((s) => s.closed),
    [false, false],
  );
});

test('the same address and token under another socket class replaces and closes the old session', async () => {
  const { WS } = fakeSockets();
  const old = sessionFor('http://a:8123', 't', WS);
  const fresh = sessionFor('http://a:8123', 't', fakeSockets().WS);
  assert.notEqual(fresh, old);
  await closed(old);
});

test('the registry holds at most one session per home plus one, and evicts the least recently used', async () => {
  const { WS } = fakeSockets();
  const base = (i: number) => `http://home${i}:8123`;
  const sessions = Array.from({ length: MAX_HOMES + 1 }, (_, i) => sessionFor(base(i), 't', WS));
  assert.equal(sessionFor(base(0), 't', WS), sessions[0]); // used again: no longer the oldest
  const last = sessionFor(base(MAX_HOMES + 1), 't', WS);
  await closed(sessions[1]);
  assert.equal(sessionFor(base(0), 't', WS), sessions[0]);
  assert.equal(sessionFor(base(MAX_HOMES + 1), 't', WS), last);
  assert.notEqual(sessionFor(base(1), 't', WS), sessions[1]);
});

test('the registry is on globalThis, so a hot reload keeps the open sessions', () => {
  const { WS } = fakeSockets();
  sessionFor('http://a:8123', 't', WS);
  const held = (globalThis as { __doshyHaWs?: Map<string, unknown> }).__doshyHaWs;
  assert.ok(held instanceof Map);
  assert.equal(held.size, 1);
});

test('closeAllSessions closes every session and forgets them', async () => {
  const { WS } = fakeSockets();
  const a = sessionFor('http://a:8123', 't', WS);
  const b = sessionFor('http://b:8123', 't', WS);
  closeAllSessions();
  await closed(a);
  await closed(b);
  assert.notEqual(sessionFor('http://a:8123', 't', WS), a);
});
