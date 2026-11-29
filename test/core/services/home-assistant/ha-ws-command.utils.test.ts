import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  socketUrl,
  wsCommand,
  type Socket,
} from '@/core/services/home-assistant/ha-ws-command.utils';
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

test('a calendar delete goes out as the exact WebSocket frame, once authenticated, and the result is returned', async () => {
  FakeSocket.script = (s, m) => {
    if (m.type === 'auth') s.say({ type: 'auth_ok' });
    else s.say({ id: 1, type: 'result', success: true, result: null });
  };
  const body = deleteBody(ev({ recurrenceId: '20261121T100000Z' }), 'future');
  const v = validateDelete(body);
  assert.ok(v.ok);
  await wsCommand('http://ha:8123', 'SECRET', FakeSocket, v.value, 'could not delete');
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

test("a refused calendar delete rejects with the caller's sentence, not HA's", async () => {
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
    wsCommand(
      'http://ha',
      'x',
      FakeSocket,
      { type: 'calendar/event/delete' },
      'Home Assistant could not delete the event',
    ),
    (e: Error) => e.message === 'Home Assistant could not delete the event',
  );
});
