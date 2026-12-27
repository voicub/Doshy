// One persistent, shared WebSocket to one Home Assistant: commands and subscriptions are multiplexed over it (one connect and one token handshake instead of one per command).
// It reconnects with a growing pause instead of a storm, notices a stalled Home Assistant with a ping, and closes itself when nothing needs it.
import { isRecord } from '@/core/utils/guards.utils';
import { haProblem, haRecovered } from './ha-log-throttle.utils';
import { socketUrl, type Socket, type SocketFactory } from './ha-ws-socket.utils';
import {
  COMMAND_MS,
  IDLE_MS,
  PING_MS,
  PONG_MS,
  REFUSED_MS,
  STABLE_MS,
  backoffMs,
  later,
} from './ha-ws-timing.utils';

export type WsSessionStatus = 'idle' | 'connecting' | 'ready' | 'backoff' | 'refused';

const UNREACHABLE = 'Could not reach Home Assistant';
const CLOSED = 'Connection closed';
const REFUSED = 'Home Assistant refused the token';
const TOO_SLOW = 'Home Assistant did not answer in time';

let sessions = 0; // names a session in the log throttle (never an address or a token)

type Timer = NodeJS.Timeout;
type Command = Record<string, unknown>;
type Entry = {
  command: Command;
  failure: string;
  id: number;
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: Timer;
};
type Sub = { command: Command; onEvent: (event: unknown) => void; onOpen?: () => void; id: number };

export class HaWsSession {
  readonly #token: string; // private field: not enumerable, not in JSON, never in a message
  private readonly base: string;
  private readonly who: string;
  private readonly WS: SocketFactory;
  private readonly idleMs: number;
  private readonly pingMs: number;
  private readonly pongMs: number;
  private state: WsSessionStatus = 'idle';
  private ws: Socket | null = null;
  private dead = false;
  private lastId = 0; // Home Assistant wants the ids of one connection to increase
  private authSent = false;
  private attempt = 0;
  private lastRx = 0;
  private pinging = true; // waiting for a sign of life (before ready: for the handshake)
  private readonly waiting = new Set<Entry>(); // asked before the handshake finished
  private readonly pending = new Map<number, Entry>();
  private readonly subs = new Set<Sub>();
  private readonly events = new Map<number, Sub>();
  private idleTimer?: Timer;
  private holdTimer?: Timer;
  private watchTimer?: Timer;
  private stableTimer?: Timer;

  constructor(opts: {
    base: string;
    token: string;
    WS: SocketFactory;
    idleMs?: number;
    pingMs?: number;
    pongMs?: number;
  }) {
    this.base = opts.base;
    this.#token = opts.token;
    this.who = String(++sessions);
    this.WS = opts.WS;
    this.idleMs = opts.idleMs ?? IDLE_MS;
    this.pingMs = opts.pingMs ?? PING_MS;
    this.pongMs = opts.pongMs ?? PONG_MS;
  }

  get status(): WsSessionStatus {
    return this.state;
  }

  /** One command over the shared connection. Rejects: refused token, closed, unreachable, too slow (only THAT command), or `Error(failure)` with Home Assistant's code as `haCode`. */
  command(command: Command, failure: string, timeoutMs = COMMAND_MS): Promise<unknown> {
    if (this.dead) return Promise.reject(new Error(CLOSED));
    if (this.state === 'refused') return Promise.reject(new Error(REFUSED));
    if (this.state === 'backoff') return Promise.reject(new Error(UNREACHABLE)); // no retry storm while it is down
    const { promise, resolve, reject } = Promise.withResolvers<unknown>();
    const entry: Entry = {
      command,
      failure,
      id: 0,
      resolve,
      reject,
      timer: later(() => {
        this.waiting.delete(entry);
        this.pending.delete(entry.id);
        reject(new Error(TOO_SLOW));
      }, timeoutMs),
    };
    this.armIdle();
    if (this.state === 'ready') this.send(entry);
    else {
      this.waiting.add(entry);
      if (this.state === 'idle') this.connect();
    }
    return promise;
  }

  /** Server push: sends `command`, hands each `event` of it to `onEvent`; after every (re)connect subscribes again and calls `onOpen` (the caller resyncs). Returns the unsubscribe. */
  subscribe(command: Command, onEvent: (event: unknown) => void, onOpen?: () => void): () => void {
    if (this.dead) return () => {};
    const sub: Sub = { command, onEvent, onOpen, id: 0 };
    this.subs.add(sub);
    this.armIdle();
    if (this.state === 'ready') {
      this.subscribeNow(sub);
      this.opened(sub);
    } else if (this.state === 'idle') this.connect();
    return () => {
      if (!this.subs.delete(sub)) return;
      this.events.delete(sub.id);
      if (this.state === 'ready' && sub.id)
        this.tx({ id: ++this.lastId, type: 'unsubscribe_events', subscription: sub.id });
      sub.id = 0;
      this.armIdle();
    };
  }

  /** Ends the session for good: pending commands fail, nothing reconnects. */
  close(): void {
    this.dead = true;
    for (const t of [this.idleTimer, this.holdTimer]) clearTimeout(t);
    this.stop();
    this.reject(CLOSED);
    this.subs.clear();
    this.state = 'idle';
  }

  private connect(): void {
    this.state = 'connecting';
    this.authSent = false;
    this.lastId = 0;
    this.lastRx = Date.now();
    this.pinging = true;
    let ws: Socket;
    try {
      ws = new this.WS(socketUrl(this.base));
    } catch {
      return this.down(UNREACHABLE);
    }
    this.ws = ws;
    ws.onmessage = (e) => this.onMessage(e.data);
    ws.onerror = () => this.down(UNREACHABLE);
    ws.onclose = () => this.down(CLOSED);
    this.watch(this.pongMs);
  }

  private onMessage(raw: unknown): void {
    this.lastRx = Date.now();
    let m: unknown;
    try {
      m = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (!isRecord(m)) return;
    switch (m.type) {
      case 'event': {
        const sub = typeof m.id === 'number' ? this.events.get(m.id) : undefined;
        try {
          sub?.onEvent(m.event);
        } catch {
          /* a failing listener must not take the shared connection down: listeners validate their own input */
        }
        break;
      }
      case 'result':
        this.settle(m);
        break;
      case 'auth_required':
        if (!this.authSent) {
          this.authSent = true;
          this.tx({ type: 'auth', access_token: this.#token });
        }
        break;
      case 'auth_ok':
        this.ready();
        break;
      case 'auth_invalid':
        this.stop();
        this.hold('refused', REFUSED_MS);
        haProblem('websocket', new Error(REFUSED), this.who);
        this.reject(REFUSED);
        return;
    }
    if (this.state === 'ready') this.pinging = false;
  }

  private settle(m: Record<string, unknown>): void {
    const entry = typeof m.id === 'number' ? this.pending.get(m.id) : undefined;
    if (!entry) return; // the late answer of a command that timed out, or a subscribe / ping result
    this.pending.delete(entry.id);
    clearTimeout(entry.timer);
    if (m.success) entry.resolve(m.result);
    else
      entry.reject(
        Object.assign(new Error(entry.failure), {
          haCode: isRecord(m.error) ? m.error.code : undefined,
        }),
      );
  }

  private ready(): void {
    if (this.state !== 'connecting') return;
    this.state = 'ready';
    haRecovered('websocket', this.who); // one line, and only when the loss below was logged
    this.stableTimer = later(() => {
      this.attempt = 0;
    }, STABLE_MS);
    for (const sub of this.subs) this.subscribeNow(sub);
    for (const entry of this.waiting) {
      if (this.state !== 'ready') return;
      this.waiting.delete(entry);
      this.send(entry);
    }
    for (const sub of this.subs) this.opened(sub);
  }

  private send(entry: Entry): void {
    entry.id = ++this.lastId;
    this.pending.set(entry.id, entry);
    this.tx({ ...entry.command, id: entry.id });
  }

  private subscribeNow(sub: Sub): void {
    sub.id = ++this.lastId;
    this.events.set(sub.id, sub);
    this.tx({ ...sub.command, id: sub.id });
  }

  private opened(sub: Sub): void {
    if (this.state !== 'ready' || !this.subs.has(sub)) return;
    try {
      sub.onOpen?.();
    } catch {
      /* the listener resyncs by itself the next time */
    }
  }

  private tx(message: Command): void {
    try {
      this.ws?.send(JSON.stringify(message));
    } catch {
      this.down(CLOSED);
    }
  }

  /** The connection is lost: fail what waits for it and pause (1 s, 2, 4 ... 15 s, plus jitter) before trying again. */
  private down(message: string): void {
    this.stop();
    if (!this.dead) {
      this.attempt++;
      this.hold('backoff', backoffMs(this.attempt));
      haProblem('websocket', new Error(message), this.who); // one line per incident (ha-log-throttle.utils.ts), not one per drop
    }
    this.reject(message);
  }

  /** Pauses in `state`; afterwards a session with subscriptions reconnects by itself, any other waits for the next command. */
  private hold(state: 'backoff' | 'refused', ms: number): void {
    this.state = state;
    clearTimeout(this.holdTimer);
    this.holdTimer = later(() => {
      if (this.subs.size) this.connect();
      else this.state = 'idle';
    }, ms);
  }

  /** Drops the socket and its timers (not the hold or idle timers). */
  private stop(): void {
    const ws = this.ws;
    this.ws = null;
    clearTimeout(this.watchTimer);
    clearTimeout(this.stableTimer);
    this.events.clear();
    for (const sub of this.subs) sub.id = 0;
    if (!ws) return;
    ws.onmessage = ws.onerror = ws.onclose = null;
    try {
      ws.close();
    } catch {
      /* already closed */
    }
  }

  private reject(message: string): void {
    const entries = [...this.waiting, ...this.pending.values()];
    this.waiting.clear();
    this.pending.clear();
    for (const entry of entries) {
      clearTimeout(entry.timer);
      entry.reject(new Error(message));
    }
  }

  private watch(ms: number): void {
    clearTimeout(this.watchTimer);
    this.watchTimer = later(() => this.check(), ms);
  }

  /** Silence for `pingMs` earns a ping; nothing at all within `pongMs` of it (or of the connect) is a stalled Home Assistant: drop the socket. */
  private check(): void {
    if (this.pinging) return this.down(this.state === 'ready' ? CLOSED : UNREACHABLE);
    const silent = Date.now() - this.lastRx;
    if (silent < this.pingMs) return this.watch(this.pingMs - silent);
    this.pinging = true;
    this.tx({ id: ++this.lastId, type: 'ping' });
    if (this.ws) this.watch(this.pongMs);
  }

  private armIdle(): void {
    clearTimeout(this.idleTimer);
    this.idleTimer = later(() => {
      if (this.pending.size || this.waiting.size || this.subs.size) return this.armIdle();
      if (this.state !== 'ready' && this.state !== 'connecting') return; // a pause keeps its own timer
      this.stop();
      this.state = 'idle';
    }, this.idleMs);
  }
}
