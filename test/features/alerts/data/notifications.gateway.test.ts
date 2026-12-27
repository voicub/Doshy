import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { NotificationsGateway } from '@/features/alerts/data/notifications.gateway';
import type { Socket } from '@/core/services/home-assistant/ha-ws-command.utils';
import { rawNotification as raw } from '@test/features/alerts/domain/notification.fixture';

type Script = (socket: ScriptedSocket, message: Record<string, unknown>) => void;
type ScriptedSocket = Socket & { say(m: unknown): void };
type SentLog = ScriptedSocket & { sent: Record<string, unknown>[]; closed: boolean; url: string };

/** A WebSocket that is only a script: what the gateway sends is recorded, what Home Assistant answers is the script's business. */
function socketClass(script: Script) {
  const made: SentLog[] = [];
  class FakeSocket implements Socket {
    sent: Record<string, unknown>[] = [];
    closed = false;
    onmessage: Socket['onmessage'] = null;
    onerror: Socket['onerror'] = null;
    onclose: Socket['onclose'] = null;
    constructor(public url: string) {
      made.push(this);
      queueMicrotask(() => this.say({ type: 'auth_required' }));
    }
    say(m: unknown) {
      this.onmessage?.({ data: JSON.stringify(m) });
    }
    send(data: string) {
      const m = JSON.parse(data) as Record<string, unknown>;
      this.sent.push(m);
      script(this, m);
    }
    close() {
      this.closed = true;
    }
  }
  return { FakeSocket, made };
}

const answers =
  (result: unknown): Script =>
  (s, m) => {
    if (m.type === 'auth') s.say({ type: 'auth_ok' });
    if (m.type === 'persistent_notification/get') s.say({ id: 1, type: 'result', success: true, result });
  };

describe('NotificationsGateway.read', () => {
  // These scripts speak the one-shot protocol (command id 1, socket closed after the answer); the shared connection has its own tests.
  beforeEach(() => {
    vi.stubEnv('DOSHY_HA_SHARED_WS', 'off');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('authenticates, asks for the notifications and returns them shaped, newest first', async () => {
    const { FakeSocket, made } = socketClass(
      answers([raw('old', '2026-01-01T00:00:00Z'), raw('new', '2026-02-01T00:00:00Z'), raw('bad id!', 'x')]),
    );
    const out = await new NotificationsGateway(FakeSocket).read(MAIN_HA_HOME);
    expect(out.map((n) => n.id)).toEqual(['new', 'old']);
    expect(made[0].sent).toEqual([
      { type: 'auth', access_token: 'secret-token' },
      { id: 1, type: 'persistent_notification/get' },
    ]);
    expect(made[0].url).toBe('ws://ha.local:8123/api/websocket');
    expect(made[0].closed).toBe(true);
  });

  it('rejects when Home Assistant refuses the token', async () => {
    const { FakeSocket } = socketClass((s, m) => {
      if (m.type === 'auth') s.say({ type: 'auth_invalid' });
    });
    await expect(new NotificationsGateway(FakeSocket).read(MAIN_HA_HOME)).rejects.toThrow(/refused/);
  });

  it('rejects with its own sentence when the command fails', async () => {
    const { FakeSocket } = socketClass((s, m) => {
      if (m.type === 'auth') s.say({ type: 'auth_ok' });
      else s.say({ id: 1, type: 'result', success: false });
    });
    await expect(new NotificationsGateway(FakeSocket).read(MAIN_HA_HOME)).rejects.toThrow(
      'Home Assistant could not list notifications',
    );
  });

  it('rejects when the connection drops or errors', async () => {
    const dropped = socketClass((s) => s.onclose?.({}));
    await expect(new NotificationsGateway(dropped.FakeSocket).read(MAIN_HA_HOME)).rejects.toThrow(/closed/);
    const broken = socketClass((s) => s.onerror?.({}));
    await expect(new NotificationsGateway(broken.FakeSocket).read(MAIN_HA_HOME)).rejects.toThrow(/reach/);
  });
});
