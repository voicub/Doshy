import { afterEach, beforeEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { HaWsSession } from '@/core/services/home-assistant/ha-ws-session.utils';
import type { SocketFactory } from '@/core/services/home-assistant/ha-ws-socket.utils';
import { advance, fakeSockets, flush } from './ha-ws.harness';

const TOKEN = 'SECRET-TOKEN-123';
const BASE = 'http://ha.local:8123';
const SUBSCRIBE = { type: 'subscribe_events', event_type: 'state_changed' };
const make = (WS: SocketFactory) => new HaWsSession({ base: BASE, token: TOKEN, WS });

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0);
});
afterEach(() => {
  vi.useRealTimers();
});

test('what one session loses and regains is logged on its own: another session never ends or hides its incident', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const lines = () => log.mock.calls.map((c) => String(c[0]));
  const a = fakeSockets();
  const b = fakeSockets({ manual: true }); // its handshake is done by hand below
  const sa = make(a.WS);
  const sb = make(b.WS);
  sa.subscribe(SUBSCRIBE, () => {});
  sb.subscribe(SUBSCRIBE, () => {});
  await flush();
  b.made[0].say({ type: 'auth_required' });
  b.made[0].say({ type: 'auth_ok' });
  assert.equal(sb.status, 'ready');
  assert.deepEqual(lines(), []);

  a.made[0].drop();
  b.made[0].drop(); // the same words as the loss of the other session: still its own line
  assert.deepEqual(lines(), ['websocket: Connection closed', 'websocket: Connection closed']);

  await advance(1000); // the first is back; the second has connected and waits for its handshake
  assert.equal(sa.status, 'ready');
  assert.equal(sb.status, 'connecting');
  assert.deepEqual(lines().slice(2), ['websocket: Home Assistant answers again']);

  b.made[1].say({ type: 'auth_required' });
  b.made[1].say({ type: 'auth_ok' });
  assert.equal(sb.status, 'ready');
  assert.deepEqual(lines().slice(3), ['websocket: Home Assistant answers again']);
  for (const line of lines()) assert.ok(!line.includes(TOKEN) && !line.includes('ha.local'), line);
});

test('a loss that goes on is logged once per session, not once per try', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { WS, made } = fakeSockets({ manual: true });
  const s = make(WS);
  s.subscribe(SUBSCRIBE, () => {});
  for (let i = 0; i < 6; i++) {
    made.at(-1)!.fail(); // the connect fails, again and again, on a growing pause
    await advance(40_000);
  }
  assert.ok(made.length >= 6);
  assert.deepEqual(
    log.mock.calls.map((c) => String(c[0])),
    ['websocket: Could not reach Home Assistant'],
  );
});
