import { vi } from 'vitest';
import type { Socket, SocketFactory } from '@/core/services/home-assistant/ha-ws-socket.utils';

export type Msg = Record<string, unknown>;
export type FakeWs = Socket & {
  url: string;
  sent: Msg[];
  closed: boolean;
  say(m: unknown): void;
  drop(): void;
  fail(): void;
  /** the messages of this type sent so far */
  of(type: string): Msg[];
};
type Options = {
  /** Nothing happens by itself: the test says `auth_required`, `auth_ok`, answers... */
  manual?: boolean;
  /** Answer a ping with a pong (default true). */
  pong?: boolean;
  /** What Home Assistant does with a message that is not the handshake or a ping. */
  script?: (socket: FakeWs, message: Msg) => void;
};

/** A WebSocket class that is only a script, and the list of the sockets it made (one per connect). */
export function fakeSockets(opts: Options = {}) {
  const made: FakeWs[] = [];
  class FakeSocket implements FakeWs {
    sent: Msg[] = [];
    closed = false;
    onmessage: Socket['onmessage'] = null;
    onerror: Socket['onerror'] = null;
    onclose: Socket['onclose'] = null;
    constructor(readonly url: string) {
      made.push(this);
      if (!opts.manual) queueMicrotask(() => this.say({ type: 'auth_required' }));
    }
    say(m: unknown) {
      this.onmessage?.({ data: JSON.stringify(m) });
    }
    drop() {
      this.onclose?.({});
    }
    fail() {
      this.onerror?.({});
    }
    of(type: string) {
      return this.sent.filter((m) => m.type === type);
    }
    send(data: string) {
      const m = JSON.parse(data) as Msg;
      this.sent.push(m);
      if (opts.manual) return;
      if (m.type === 'auth') this.say({ type: 'auth_ok' });
      else if (m.type === 'ping') {
        if (opts.pong !== false) this.say({ id: m.id, type: 'pong' });
      } else opts.script?.(this, m);
    }
    close() {
      this.closed = true;
    }
  }
  return { WS: FakeSocket as SocketFactory, made };
}

/** Answers `message` with a successful result. */
export const ok = (s: FakeWs, m: Msg, result: unknown = null) =>
  s.say({ id: m.id, type: 'result', success: true, result });

/** Lets the promise chains of the code under test run (fake timers do not touch microtasks). */
export async function flush(): Promise<void> {
  for (let i = 0; i < 30; i++) await Promise.resolve();
}

/** Moves the fake clock and lets the chains settle. */
export async function advance(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  await flush();
}
