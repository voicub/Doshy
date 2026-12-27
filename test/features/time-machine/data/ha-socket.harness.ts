import { vi } from 'vitest';
import type { Socket } from '@/core/services/home-assistant/ha-ws-command.utils';

type Reply = (command: Record<string, unknown>) => unknown;

/** A WebSocket to Home Assistant that authenticates and answers each command through `FakeSocket.reply` (a `result` value, or `{ error }` for a refused command). Stub it as the global `WebSocket`. */
export class FakeSocket implements Socket {
  static reply: Reply = () => [];
  static opened: FakeSocket[] = [];
  static reset(): void {
    vi.stubEnv('DOSHY_HA_SHARED_WS', 'off'); // these tests count the sockets and read the ids: one socket per command, as before the shared session
    FakeSocket.opened = [];
    FakeSocket.reply = () => [];
  }
  /** The commands sent after the handshake, over every socket opened. */
  static commands(): Record<string, unknown>[] {
    return FakeSocket.opened.flatMap((s) => s.sent.filter((m) => m.type !== 'auth'));
  }
  sent: Record<string, unknown>[] = [];
  onmessage: Socket['onmessage'] = null;
  onerror: Socket['onerror'] = null;
  onclose: Socket['onclose'] = null;
  constructor(readonly url: string) {
    FakeSocket.opened.push(this);
    queueMicrotask(() => this.say({ type: 'auth_required' }));
  }
  say(m: unknown) {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
  send(d: string) {
    const m = JSON.parse(d) as Record<string, unknown>;
    this.sent.push(m);
    if (m.type === 'auth') return this.say({ type: 'auth_ok' });
    const answer = FakeSocket.reply(m);
    const failed = typeof answer === 'object' && answer !== null && 'error' in answer;
    this.say({ id: 1, type: 'result', success: !failed, ...(failed ? { error: { code: 'unknown_error' } } : { result: answer }) });
  }
  close() {}
}
