import { afterEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import {
  socketUrl,
  wsCommand,
  wsCommandOnce,
  type Socket,
} from '@/core/services/home-assistant/ha-ws-command.utils';
import { closeAllSessions } from '@/core/services/home-assistant/ha-ws-pool.utils';
import { advance, fakeSockets, flush, ok } from './ha-ws.harness';
import { deleteBody, validateDelete } from '@/features/calendar/domain/calendar-input.utils';
import type { CalEvent } from '@/features/calendar/domain/calendar.utils';

class FakeSocket implements Socket {
  static script: (s: FakeSocket, msg: Record<string, unknown>) => void = () => {};
  static last: FakeSocket;
  static url = '';
  sent: Record<string, unknown>[] = [];
  closed = false;
  onmessage: Socket['onmessage'] = null;
  onerror: Socket['onerror'] = null;
  onclose: Socket['onclose'] = null;
  constructor(url: string) {
    FakeSocket.url = url;
    FakeSocket.last = this;
    queueMicrotask(() => this.say({ type: 'auth_required' }));
  }
  say(m: unknown) {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
  send(d: string) {
    const m = JSON.parse(d);
    this.sent.push(m);
    FakeSocket.script(this, m);
  }
  close() {
    this.closed = true;
  }
}

test('socket url swaps http for ws and tolerates a trailing slash', () => {
  assert.equal(socketUrl('http://ha.local:8123/'), 'ws://ha.local:8123/api/websocket');
  assert.equal(socketUrl('https://ha.example.org'), 'wss://ha.example.org/api/websocket');
});

const ev = (over: Partial<CalEvent>): CalEvent => ({
  id: 'x',
  calendar: 'calendar.family',
  uid: 'u1',
  title: 'T',
  description: '',
  location: '',
  allDay: false,
  start: 0,
  end: 1,
  ...over,
});

test('one-shot: a calendar delete goes out as the exact WebSocket frame, once authenticated, and the result is returned', async () => {
  FakeSocket.script = (s, m) => {
    if (m.type === 'auth') s.say({ type: 'auth_ok' });
    else s.say({ id: 1, type: 'result', success: true, result: null });
  };
  const body = deleteBody(ev({ recurrenceId: '20261121T100000Z' }), 'future');
  const v = validateDelete(body);
  assert.ok(v.ok);
  await wsCommandOnce('http://ha:8123', 'SECRET', FakeSocket, v.value, 'could not delete');
  assert.deepEqual(FakeSocket.last.sent, [
    { type: 'auth', access_token: 'SECRET' },
    {
      id: 1,
      type: 'calendar/event/delete',
      entity_id: 'calendar.family',
      uid: 'u1',
      recurrence_id: '20261121T100000Z',
      recurrence_range: 'THIS_AND_FUTURE',
    },
  ]);
  assert.equal(FakeSocket.last.closed, true);
});

test("one-shot: a refused calendar delete rejects with the caller's sentence, not HA's", async () => {
  FakeSocket.script = (s, m) => {
    if (m.type === 'auth') s.say({ type: 'auth_ok' });
    else
      s.say({
        id: 1,
        type: 'result',
        success: false,
        error: { code: 'not_found', message: 'internal detail' },
      });
  };
  await assert.rejects(
    wsCommandOnce(
      'http://ha',
      'x',
      FakeSocket,
      { type: 'calendar/event/delete' },
      'Home Assistant could not delete the event',
    ),
    (e: Error) => e.message === 'Home Assistant could not delete the event',
  );
});

afterEach(() => {
  closeAllSessions();
  vi.useRealTimers();
});

test('with the shared sessions on, commands of one home ride one open socket with increasing ids', async () => {
  const { WS, made } = fakeSockets({ script: (s, m) => ok(s, m, m.type) });
  assert.equal(await wsCommand('http://ha:8123', 'T', WS, { type: 'a' }, 'f'), 'a');
  assert.equal(await wsCommand('http://ha:8123', 'T', WS, { type: 'b' }, 'f'), 'b');
  assert.equal(made.length, 1);
  assert.equal(made[0].closed, false);
  assert.deepEqual(made[0].sent, [
    { type: 'auth', access_token: 'T' },
    { type: 'a', id: 1 },
    { type: 'b', id: 2 },
  ]);
});

test('DOSHY_HA_SHARED_WS=off opens one socket per command and closes it, as before', async () => {
  vi.stubEnv('DOSHY_HA_SHARED_WS', 'off');
  const { WS, made } = fakeSockets({
    script: (s, m) => s.say({ id: 1, type: 'result', success: true, result: m.type }),
  });
  assert.equal(await wsCommand('http://ha:8123', 'T', WS, { type: 'a' }, 'f'), 'a');
  assert.equal(await wsCommand('http://ha:8123', 'T', WS, { type: 'b' }, 'f'), 'b');
  assert.equal(made.length, 2);
  assert.deepEqual(
    made.map((m) => m.closed),
    [true, true],
  );
  assert.deepEqual(made[1].sent.at(-1), { id: 1, type: 'b' });
});

test('the shared path waits 12 seconds unless the caller says otherwise; the one-shot path 5', async () => {
  vi.useFakeTimers();
  const { WS } = fakeSockets({ script: () => {} });
  const fate = (p: Promise<unknown>) => {
    const box = { v: 'pending' };
    p.catch((e: Error) => (box.v = e.message));
    return box;
  };
  const dflt = fate(wsCommand('http://ha:8123', 'T', WS, { type: 'a' }, 'f'));
  const short = fate(wsCommand('http://ha:8123', 'T', WS, { type: 'b' }, 'f', 5000));
  await flush();
  await advance(5000);
  assert.equal(short.v, 'Home Assistant did not answer in time');
  assert.equal(dflt.v, 'pending');
  await advance(7000);
  assert.equal(dflt.v, 'Home Assistant did not answer in time');
  vi.stubEnv('DOSHY_HA_SHARED_WS', 'off');
  const once = fate(wsCommand('http://ha2:8123', 'T', WS, { type: 'a' }, 'f'));
  await advance(4999);
  assert.equal(once.v, 'pending');
  await advance(1);
  assert.equal(once.v, 'Home Assistant did not answer in time');
});
